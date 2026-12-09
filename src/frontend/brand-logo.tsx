export function BrandLogo() {
  return <img className="brand-logo" src="/trozy-logo.webp" width={464} height={296} alt="Trozy – Quản lý phòng trọ"/>;
}

export function Brand({onNavigate}:{onNavigate?:()=>void}){return <a href="#dashboard" className="brand" aria-label="Trozy — Trang tổng quan" onClick={event=>{if(onNavigate){event.preventDefault();onNavigate();}}}><BrandLogo/></a>;}
