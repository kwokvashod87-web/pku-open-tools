import type { FeaturedToolId } from '../types';
import { DeskIcon } from './DeskIcon';

interface WorkTitleProps {
  id: FeaturedToolId;
  title: string;
  note: string;
  collaboration?: boolean;
}

export function WorkTitle({ id, title, note, collaboration }: WorkTitleProps) {
  return (
    <div className="work-title">
      <DeskIcon id={id} />
      <div>
        <h1>{title}</h1>
        <span className={collaboration ? 'collab' : 'work-note'}>{note}</span>
      </div>
    </div>
  );
}
