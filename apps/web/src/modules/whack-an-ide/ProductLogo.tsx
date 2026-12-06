import { PRODUCT_NAMES, type Product } from '../../../../../packages/game-engine/modules/whack-an-ide/rules.js';
import { JetBrainsLogo } from '../jetbrains-logo/JetBrainsLogo.js';

type LogoStyle = { readonly initials: string; readonly colors: readonly string[] };

const LOGO_STYLES: Readonly<Record<Product, LogoStyle>> = {
  rider: { initials: 'RD', colors: ['#c90f5e', '#077cfb', '#fdb60d'] },
  clion: { initials: 'CL', colors: ['#21d789', '#009ae5', '#ed358c'] },
  goland: { initials: 'GO', colors: ['#0670c7', '#a95eff', '#3bea62'] },
  phpstorm: { initials: 'PS', colors: ['#b345f1', '#765af8', '#ff318c'] },
  rubymine: { initials: 'RM', colors: ['#fe2857', '#fc801d', '#9039d0'] },
};

export function ProductLogo({ product, size = 64, fluid = false }: { readonly product: Product; readonly size?: number; readonly fluid?: boolean }) {
  return <JetBrainsLogo id={`product-${product}`} size={size} fluid={fluid} {...LOGO_STYLES[product]} />;
}

export function ProductSticker({ product }: { readonly product: Product }) {
  return (
    <div
      role="img"
      aria-label={`Sticker: ${PRODUCT_NAMES[product]}`}
      data-sticker={product}
      style={{
        display: 'grid', justifyItems: 'center', gap: 6, padding: '10px 14px', borderRadius: 14,
        background: '#fdfdfd', border: '2px dashed #9e9e9e', boxShadow: '0 3px 8px rgba(0, 0, 0, 0.35)',
        transform: 'rotate(-4deg)', color: '#1b1b1b',
      }}
    >
      <ProductLogo product={product} size={72} />
      <span style={{ fontFamily: 'system-ui', fontSize: 14, fontWeight: 800 }}>{PRODUCT_NAMES[product]}</span>
    </div>
  );
}
