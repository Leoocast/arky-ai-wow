// Primero: pasa las claves guardadas con el nombre anterior de la app a las nuevas (antes de que nadie las lea).
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { applySkin, cachedSkin } from './skin';
import '@fontsource-variable/inter';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/600.css';
import '../electron/companion.css';
import './styles.css';
// Temas: solo se aplican con <html data-skin="…"> (Ajustes → Apariencia → Tema)
import './skins/wow.css';
import './skins/moderno.css';
import './skins/clasico.css';
import './skins/juego.css';
// Sin IA (pestañas bajo el personaje, sin chat): después de los temas, para que mande con el mismo peso
import './noai.css';

// El tema recordado, antes del primer dibujo (los ajustes llegan un instante después)
applySkin(cachedSkin());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
