import { createRoot } from 'react-dom/client';

function App() {
  return <div>Mock Lab Studio</div>;
}

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(<App />);
}
