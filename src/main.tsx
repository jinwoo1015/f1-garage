import { createRoot } from 'react-dom/client'
import { GarageView } from './scene/GarageView'
import './styles.css'

createRoot(document.getElementById('root')!).render(
  <>
    <header className="top">
      <div className="brand"><img src="/f1-logo.svg" alt="F1" /><b>Garage</b></div>
      <span className="badge" title="Prototype: weather is real (OpenF1); lap-time numbers come from a demo tyre model">Prototype · Weather: real</span>
    </header>
    <main><GarageView /></main>
  </>,
)
