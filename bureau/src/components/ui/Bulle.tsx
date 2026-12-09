import { useEffect, useRef, type ReactNode } from 'react';

/**
 * Une petite fenêtre accrochée sous son bouton (« Qui ? », « Modifier »). Elle se ferme d'un clic
 * ailleurs ou avec Échap, et rend alors la main au bouton pour qu'on puisse continuer au clavier.
 */
export function Bulle({ libelle, onFermer, children }: { libelle: string; onFermer: () => void; children: ReactNode }) {
  const bulle = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = bulle.current;
    const bouton = element?.parentElement?.querySelector<HTMLButtonElement>('[aria-expanded="true"]');
    element?.querySelector<HTMLElement>('input, select, button')?.focus();
    const surClic = (e: MouseEvent) => {
      if (element && !element.parentElement?.contains(e.target as Node)) onFermer();
    };
    const surTouche = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      onFermer();
      bouton?.focus();
    };
    document.addEventListener('mousedown', surClic);
    document.addEventListener('keydown', surTouche);
    return () => {
      document.removeEventListener('mousedown', surClic);
      document.removeEventListener('keydown', surTouche);
    };
  }, [onFermer]);
  return <div ref={bulle} className="bulle" role="dialog" aria-label={libelle}>{children}</div>;
}
