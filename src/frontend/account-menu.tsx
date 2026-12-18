import { useEffect, useId, useRef } from 'react';
import { ChevronDown, LogOut, UserRound } from 'lucide-react';
import type { User } from './types';

type Props = {
  user: User;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onProfile: () => void;
  onLogout: () => void;
};

export function AccountMenu({ user, open, onOpenChange, onProfile, onLogout }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    function dismiss(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) onOpenChange(false);
    }
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [open, onOpenChange]);

  return <div className="account-menu" ref={root}
    // WebKit may blur the focused option before a mouse click reaches its button.
    onMouseDown={event => {
      if (open && event.button === 0 && (event.target as Element).closest('button')) event.preventDefault();
    }}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) onOpenChange(false); }}
    onKeyDown={event => {
      if (open && event.key === 'Escape') {
        event.preventDefault();
        trigger.current?.focus();
        onOpenChange(false);
      }
    }}>
    <button type="button" ref={trigger} className="profile-button" aria-label={`Menu tài khoản của ${user.name}`}
      aria-expanded={open} aria-controls={panelId} onClick={() => onOpenChange(!open)}>
      <span className="user-avatar">{user.avatarFileId
        ? <img alt="" src={`/api/files/${encodeURIComponent(user.avatarFileId)}?inline=1`}/>
        : user.name.trim().split(/\s+/).pop()?.charAt(0)}</span>
      <span><b>{user.name}</b><small>{user.role === 'landlord' ? 'Chủ trọ' : 'Người thuê'}</small></span>
      <ChevronDown size={15} aria-hidden="true"/>
    </button>
    <div id={panelId} className="account-options" role="group" aria-label="Tùy chọn tài khoản" hidden={!open}>
      <button type="button" className="quick-more-link" onClick={() => { onOpenChange(false); onProfile(); }}>
        <UserRound size={18}/>Tài khoản của tôi
      </button>
      <button type="button" className="quick-more-link" onClick={() => {
        trigger.current?.focus();
        onOpenChange(false);
        onLogout();
      }}><LogOut size={18}/>Đăng xuất</button>
    </div>
  </div>;
}
