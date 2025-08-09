from flask import Flask, jsonify, send_from_directory, request, send_file
import os
from flask_cors import CORS
import socket
from peer_client import download_file as peer_download_file
from threading import Thread
from peer_server import start_server
import json

app = Flask(__name__)
CORS(app)
SHARED_FOLDER = os.path.join(os.path.dirname(__file__), 'shared')
DOWNLOADS_FOLDER = os.path.join(os.path.dirname(__file__), 'downloads')
DHT_SERVER_IP = 'DHT_SERVER_MACHINE_IP'  # e.g., "10.42.63.89"
DHT_SERVER_PORT = 9000
SHARED_FILES_JSON = os.path.join(os.path.dirname(__file__), 'shared_files.json')

def load_shared_files():
    if not os.path.exists(SHARED_FILES_JSON):
        return []
    with open(SHARED_FILES_JSON, 'r') as f:
        try:
            return json.load(f)
        except Exception:
            return []

def save_shared_files(files):
    with open(SHARED_FILES_JSON, 'w') as f:
        json.dump(files, f)

def get_local_ip():
    return "FRIENDS_LAPTOP_IP"  # e.g., "10.42.63.91"

PEER_PORT = 10000  # You can make this configurable if needed

@app.route('/files', methods=['GET'])
def list_files():
    files = os.listdir(SHARED_FOLDER)
    return jsonify({'files': files})

@app.route('/download/<filename>', methods=['GET'])
def download_file(filename):
    return send_from_directory(SHARED_FOLDER, filename, as_attachment=True)

@app.route('/shared_files', methods=['GET'])
def get_shared_files():
    return jsonify({'shared_files': load_shared_files()})

@app.route('/upload', methods=['POST'])
def upload_file():
    if 'file' not in request.files:
        return jsonify({'error': 'No file part'}), 400
    file = request.files['file']
    if file.filename == '':
        return jsonify({'error': 'No selected file'}), 400
    file.save(os.path.join(SHARED_FOLDER, file.filename))
    # Register with DHT and add to shared_files.json
    try:
        s = socket.socket()
        s.connect((DHT_SERVER_IP, DHT_SERVER_PORT))
        cmd = f"REGISTER|{file.filename}|{get_local_ip()}|{PEER_PORT}"
        s.send(cmd.encode())
        s.recv(1024)
        s.close()
        shared_files = load_shared_files()
        if file.filename not in shared_files:
            shared_files.append(file.filename)
            save_shared_files(shared_files)
    except Exception as e:
        return jsonify({'error': f'File saved locally, but failed to register with DHT: {e}'}), 500
    return jsonify({'message': 'File uploaded and registered successfully'})

@app.route('/register', methods=['POST'])
def register_file():
    data = request.json
    filename = data.get('filename')
    peer_ip = data.get('peer_ip')
    peer_port = data.get('peer_port')
    if not filename or not peer_ip or not peer_port:
        return jsonify({'error': 'Missing data'}), 400
    try:
        s = socket.socket()
        s.connect((DHT_SERVER_IP, DHT_SERVER_PORT))
        cmd = f"REGISTER|{filename}|{peer_ip}|{peer_port}"
        s.send(cmd.encode())
        response = s.recv(1024).decode()
        s.close()
        return jsonify({'response': response})
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/search', methods=['GET'])
def search_file():
    filename = request.args.get('filename')
    if not filename:
        return jsonify({'error': 'Missing filename'}), 400
    try:
        s = socket.socket()
        s.connect((DHT_SERVER_IP, DHT_SERVER_PORT))
        cmd = f"SEARCH|{filename}"
        s.send(cmd.encode())
        response = s.recv(1024).decode()
        s.close()
        if response == 'NOTFOUND':
            return jsonify({'found': False})
        ip, port = response.split('|')
        return jsonify({'found': True, 'ip': ip, 'port': port})
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/peer_download', methods=['POST'])
def peer_download():
    data = request.json
    filename = data.get('filename')
    ip = data.get('ip')
    port = data.get('port')
    if not filename or not ip or not port:
        return jsonify({'error': 'Missing data'}), 400
    save_path = os.path.join(DOWNLOADS_FOLDER, filename)
    try:
        peer_download_file(ip, int(port), filename, save_path)
        return send_file(save_path, as_attachment=True)
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/delete_file', methods=['POST'])
def delete_file():
    data = request.json
    filename = data.get('filename')
    if not filename:
        return jsonify({'error': 'Missing filename'}), 400
    file_path = os.path.join(SHARED_FOLDER, filename)
    try:
        if os.path.exists(file_path):
            os.remove(file_path)
            # Remove from shared_files.json
            shared_files = load_shared_files()
            if filename in shared_files:
                shared_files.remove(filename)
                save_shared_files(shared_files)
            return jsonify({'success': True})
        else:
            return jsonify({'error': 'File not found'}), 404
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/connect', methods=['POST'])
def connect_to_dht():
    try:
        # Start peer server in background if not already running
        Thread(target=start_server, args=(get_local_ip(), PEER_PORT, SHARED_FOLDER), daemon=True).start()
        # Remove DHT registration of all files in /connect endpoint
        return jsonify({'success': True})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})

if __name__ == '__main__':
    print("My local IP is:", get_local_ip())
    app.run(debug=True) 