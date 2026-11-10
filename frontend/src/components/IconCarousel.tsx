import { useEffect, useMemo, useState } from 'react';
import { createShuffleBag } from '../lib/shuffleBag';
import { DepartmentIcon, ICON_SHOWCASE } from './DepartmentIcon';

const DELAY_MS = 2_200;

/** Page de connexion : les icônes des rayons défilent une à une, au hasard, sans répétition. */
export function IconCarousel() {
  const bag = useMemo(() => createShuffleBag(ICON_SHOWCASE), []);
  const [current, setCurrent] = useState(() => bag.next());

  useEffect(() => {
    const timer = setInterval(() => setCurrent(bag.next()), DELAY_MS);
    return () => clearInterval(timer);
  }, [bag]);

  return (
    <div className="icon-carousel" aria-hidden="true">
      {/* La clé change à chaque icône : React recrée l'élément, et l'animation d'entrée rejoue. */}
      <span key={current.icon} className={`icon-carousel-item palette-${current.palette}`}>
        <DepartmentIcon name={current.icon} size={88} />
      </span>
    </div>
  );
}
