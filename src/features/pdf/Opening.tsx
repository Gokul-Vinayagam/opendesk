import { useNavigate } from 'react-router-dom';
export default function Opening({ openError }: { openError: string }) {
  const navigate = useNavigate();
  return (
    <div className="content" role="status">
      {openError ? (
        <div className="pdf-empty-error" role="alert">
          <h2>Could not open PDF</h2>
          <p>{openError}</p>
          <button className="primary-button" onClick={() => navigate('/')}>
            Back to files
          </button>
        </div>
      ) : (
        'Opening PDF…'
      )}
    </div>
  );
}
