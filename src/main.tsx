import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { installChunkReloadHandler } from './lib/offline/chunkReload';
import './index.css';

// Deploy mới xoá chunk cũ: lỗi tải chunk lazy thì tải lại trang một lần (P6-20).
installChunkReloadHandler();

const root = document.getElementById('root');
if (!root) throw new Error('Thiếu #root trong index.html');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
