import React, { useState } from 'react';
import { uploadpdf } from '../services/api';

const PdfUpload = ({ onUploadSuccess }) => {
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0]);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const droppedFile = e.dataTransfer.files[0];
      if (droppedFile.type === 'application/pdf') {
        setFile(droppedFile);
      } else {
        alert('Please upload a valid PDF file.');
      }
    }
  };

  const handleUpload = async () => {
    if (!file) return alert('Please select a PDF file first.');
    setLoading(true);
    setStatus('Processing and Embedding Document...');

    try {
      const res = await uploadPdf(file);
      if (res.success) {
        setStatus(`✅ "${file.name}" Processed (${res.totalChunksStored} chunks indexed)!`);
        if (onUploadSuccess) onUploadSuccess(file.name);
      }
    } catch (err) {
      console.error(err);
      setStatus('❌ Upload Failed: ' + (err.response?.data?.error || err.message));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="upload-card">
      <h3>📄 Step 1: Upload & Ingest Document</h3>
      
      <div 
        className={`drag-drop-zone ${isDragging ? 'dragging' : ''}`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <div className="drop-icon">📁</div>
        <p>Drag & drop your PDF file here, or click to browse</p>
        <input 
          type="file" 
          accept=".pdf" 
          onChange={handleFileChange} 
          className="hidden-file-input"
          id="pdf-input"
        />
        <label htmlFor="pdf-input" className="btn-secondary">
          Choose File
        </label>
        {file && <div className="selected-file-badge">Selected: <strong>{file.name}</strong></div>}
      </div>

      <div className="upload-controls" style={{ marginTop: '15px' }}>
        <button className="btn-primary" onClick={handleUpload} disabled={loading || !file}>
          {loading ? 'Processing Embeddings...' : 'Process Document'}
        </button>
      </div>

      {status && <div className="status-badge">{status}</div>}
    </div>
  );
};

export default PdfUpload;