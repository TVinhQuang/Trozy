import { useState, type AnchorHTMLAttributes, type MouseEvent } from 'react';
import { api } from './api';
import { useApp } from './context';

type Props = AnchorHTMLAttributes<HTMLAnchorElement> & { href: string };

export async function documentBlob(url: URL) {
  const response = await fetch(url.pathname + url.search, {credentials:'same-origin'});
  if (response.ok && response.headers.get('Content-Type')?.startsWith('application/pdf')) {
    const filename = response.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1] || 'Trozy.pdf';
    return {blob:await response.blob(),filename};
  }
  if (response.status < 500) throw new Error('Không thể tải tài liệu. Hãy kiểm tra quyền truy cập hoặc tải lại trang.');
  // If the Worker cannot render this document, request the authorized definition
  // before fetching the optional local renderer. Never retry a permission error.
  const source = new URL(url);
  source.searchParams.set('definition', '1');
  const documentData = await api<{definition:object,filename:string}>(source.pathname.slice(4)+source.search);
  const [{default:pdfMake},{default:fonts}]=await Promise.all([
    import('pdfmake/build/pdfmake.min.js'), import('pdfmake/build/vfs_fonts.js'),
  ]);
  const pdf=pdfMake.createPdf(documentData.definition,undefined,undefined,fonts);
  const blob=await new Promise<Blob>(resolve=>pdf.getBlob(resolve));
  return {blob,filename:documentData.filename};
}

export function BusinessPdfLink({ href, children, ...props }: Props) {
  const { bootstrap, notify } = useApp();
  const [busy, setBusy] = useState(false);
  async function open(event: MouseEvent<HTMLAnchorElement>) {
    if (!bootstrap.capabilities?.browserPdf || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    const preview = props.target === '_blank' ? window.open('about:blank', '_blank') : null;
    if (preview) preview.opener = null;
    try {
      const url = new URL(href, location.origin);
      const {blob,filename}=await documentBlob(url);
      const objectUrl = URL.createObjectURL(blob);
      if (preview && !preview.closed) preview.location.replace(objectUrl);
      else {
        const link = document.createElement('a');
        link.href = objectUrl;
        link.download = filename;
        link.click();
      }
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
    } catch (error) {
      preview?.close();
      notify((error as Error).message, 'error');
    } finally { setBusy(false); }
  }
  return <a {...props} href={href} onClick={open} aria-busy={busy}>{busy ? 'Đang tạo PDF…' : children}</a>;
}
