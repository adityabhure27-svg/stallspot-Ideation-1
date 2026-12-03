import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
// Port 3000 matches Supabase's default Auth "Site URL" (http://localhost:3000), so email links work without extra setup.
export default defineConfig({ plugins: [react()], server: { port: 3000 }, preview: { port: 3000 }, test: { environment: 'node' } } as any)
