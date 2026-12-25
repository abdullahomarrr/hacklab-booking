import react from '@vitejs/plugin-react-swc';
import { defineConfig } from 'vite';
import fakeSignIn from './dev/fakeSignIn';

// https://vite.dev/config/
export default defineConfig({
    plugins: [react(), fakeSignIn()],
    server: { port: 3000, strictPort: true },
});
