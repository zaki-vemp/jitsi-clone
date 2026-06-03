import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import './index.css'
import JoinPage from './pages/JoinPage'
import PreJoinPage from './pages/PreJoinPage'
import RoomPage from './pages/RoomPage'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<JoinPage />} />
        <Route path="/prejoin/:roomName" element={<PreJoinPage />} />
        <Route path="/:roomName" element={<RoomPage />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
)
