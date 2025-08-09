document.addEventListener('DOMContentLoaded', () => {
    const filesList = document.getElementById('files-list');
    const uploadForm = document.getElementById('upload-form');
    const uploadMessage = document.getElementById('upload-message');
    const searchForm = document.getElementById('search-form');
    const searchInput = document.getElementById('search-input');
    const searchMessage = document.getElementById('search-message');
    const searchResults = document.getElementById('search-results');
    const connectBtn = document.getElementById('connect-btn');
    const connectStatus = document.getElementById('connect-status');
    const sharedFilesList = document.getElementById('shared-files-list');

    // Fetch and display local files
    function fetchFiles() {
        fetch('http://127.0.0.1:5000/files')
            .then(res => res.json())
            .then(data => {
                filesList.innerHTML = '';
                data.files.forEach(filename => {
                    const li = document.createElement('li');
                    li.textContent = filename;
                    const deleteBtn = document.createElement('button');
                    deleteBtn.className = 'delete-btn';
                    deleteBtn.innerHTML = `<span class="delete-icon">\
                        <svg width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><polyline points='3 6 5 6 21 6'></polyline><path d='M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2'></path><line x1='10' y1='11' x2='10' y2='17'></line><line x1='14' y1='11' x2='14' y2='17'></line></svg></span>Delete`;
                    deleteBtn.onclick = () => {
                        if (confirm(`Delete ${filename}?`)) {
                            fetch(`http://127.0.0.1:5000/delete_file`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ filename })
                            })
                            .then(res => res.json())
                            .then(() => { fetchFiles(); fetchSharedFiles(); });
                        }
                    };
                    li.appendChild(deleteBtn);
                    filesList.appendChild(li);
                });
            });
    }

    // Fetch and display shared files
    function fetchSharedFiles() {
        fetch('http://127.0.0.1:5000/shared_files')
            .then(res => res.json())
            .then(data => {
                sharedFilesList.innerHTML = '';
                data.shared_files.forEach(filename => {
                    const li = document.createElement('li');
                    li.textContent = filename;
                    sharedFilesList.appendChild(li);
                });
            });
    }

    // Register file with DHT server
    function registerFileWithDHT(filename) {
        // You may want to get the peer's IP and port dynamically; for now, use localhost and a fixed port
        fetch('http://127.0.0.1:5000/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                filename: filename,
                peer_ip: '127.0.0.1', // Change if needed
                peer_port: 10000      // Change if needed
            })
        })
        .then(res => res.json())
        .then(data => {
            // Optionally show a message
        });
    }

    // Handle file upload
    uploadForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const fileInput = document.getElementById('file-input');
        const file = fileInput.files[0];
        if (!file) return;
        const formData = new FormData();
        formData.append('file', file);
        fetch('http://127.0.0.1:5000/upload', {
            method: 'POST',
            body: formData
        })
        .then(res => res.json())
        .then(data => {
            uploadMessage.textContent = data.message || data.error;
            uploadMessage.style.color = data.error ? 'red' : 'green';
            fetchFiles();
            fetchSharedFiles();
            uploadForm.reset();
            if (!data.error) {
                registerFileWithDHT(file.name);
            }
        })
        .catch(() => {
            uploadMessage.textContent = 'Upload failed.';
            uploadMessage.style.color = 'red';
        });
    });

    // Handle DHT search
    searchForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const filename = searchInput.value.trim();
        if (!filename) return;
        searchMessage.textContent = '';
        searchResults.innerHTML = '';
        fetch(`http://127.0.0.1:5000/search?filename=${encodeURIComponent(filename)}`)
            .then(res => res.json())
            .then(data => {
                if (data.found) {
                    const li = document.createElement('li');
                    li.textContent = `${filename} found at ${data.ip}:${data.port}`;
                    const downloadBtn = document.createElement('button');
                    downloadBtn.textContent = 'Download from Peer';
                    downloadBtn.onclick = () => {
                        searchMessage.textContent = 'Downloading...';
                        fetch('http://127.0.0.1:5000/peer_download', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ filename, ip: data.ip, port: data.port })
                        })
                        .then(async res => {
                            if (res.ok) {
                                // Download the file as a blob
                                const blob = await res.blob();
                                const url = window.URL.createObjectURL(blob);
                                const a = document.createElement('a');
                                a.href = url;
                                a.download = filename;
                                document.body.appendChild(a);
                                a.click();
                                a.remove();
                                window.URL.revokeObjectURL(url);
                                searchMessage.textContent = 'Download complete!';
                            } else {
                                const err = await res.json();
                                searchMessage.textContent = err.error || 'Download failed.';
                            }
                        })
                        .catch(() => {
                            searchMessage.textContent = 'Download failed.';
                        });
                    };
                    li.appendChild(downloadBtn);
                    searchResults.appendChild(li);
                } else {
                    searchMessage.textContent = 'File not found in DHT network.';
                }
            })
            .catch(() => {
                searchMessage.textContent = 'Search failed.';
            });
    });

    connectBtn.addEventListener('click', () => {
        connectStatus.textContent = 'Connecting...';
        fetch('http://127.0.0.1:5000/connect', { method: 'POST' })
            .then(res => res.json())
            .then(data => {
                if (data.success) {
                    connectStatus.textContent = 'Connected!';
                    connectStatus.style.color = '#22c55e';
                } else {
                    connectStatus.textContent = data.error || 'Failed to connect.';
                    connectStatus.style.color = 'red';
                }
            })
            .catch(() => {
                connectStatus.textContent = 'Failed to connect.';
                connectStatus.style.color = 'red';
            });
    });

    fetchFiles();
    fetchSharedFiles();
}); 