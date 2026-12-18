import { useEffect, useState } from 'react';
import { FiBookOpen } from 'react-icons/fi';
import { adminService } from '../services/admin.js';
import { coverImageUrl } from '../services/catalog.js';

export default function BookCover({ book, large = false }) {
  const [privateCover, setPrivateCover] = useState(null);
  const [failedSource, setFailedSource] = useState('');
  const path = book.coverImage;
  const id = book._id;
  const revision = book.updatedAt;
  const isPrivate = path?.startsWith('/api/admin/books/');

  useEffect(() => {
    if (!isPrivate) return;
    const controller = new AbortController();
    let url;
    adminService.getBookCover(id, { signal: controller.signal }).then((file) => {
      if (controller.signal.aborted) return;
      url = URL.createObjectURL(file);
      setPrivateCover({ url, id, revision });
    }).catch(() => {});
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [id, isPrivate, revision]);

  const source = isPrivate
    ? privateCover?.id === id && privateCover.revision === revision && privateCover.url
    : coverImageUrl(path, revision);
  return source && source !== failedSource
    ? <img src={source} alt={`Cover of ${book.title}`} loading={large ? 'eager' : 'lazy'} onError={() => setFailedSource(source)} />
    : <div className={`cover-placeholder${large ? ' cover-placeholder-large' : ''}`}><FiBookOpen aria-hidden="true" /></div>;
}
