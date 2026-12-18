import { FiBookOpen } from 'react-icons/fi';

export default function LoadingSpinner({ label = 'Gathering the good reads…', full = false }) {
  return <div className={`loading-state${full ? ' loading-state-full' : ''}`} role="status"><span className="spinner-mark"><FiBookOpen /></span><span>{label}</span></div>;
}
