// Stylesheets imported for their side effect (bundled by Vite)
declare module '*.css';
// Files imported for their address (Vite "?url": copied to the output, the import gives the URL)
declare module '*?url' {
  const url: string;
  export default url;
}
