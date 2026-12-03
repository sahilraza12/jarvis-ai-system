import axios from 'axios';

const API_BASE_URL = 'http://localhost:5000/api';

// 1. PDF Upload API Call
export const uploadPdf = async (file) => {
  const formData = new FormData();
  formData.append('pdf', file);
  const response = await axios.post(`${API_BASE_URL}/upload-pdf`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  });
  return response.data;
};

// 2. Chat Query API Call
export const askQuestion = async (question) => {
  const response = await axios.post(`${API_BASE_URL}/chat`, { question }, {
    timeout: 65_000
  });
  return response.data;
};

// 3. Clear Session API Call
export const clearSession = async () => {
  const response = await axios.post(`${API_BASE_URL}/clear-session`);
  return response.data;
};