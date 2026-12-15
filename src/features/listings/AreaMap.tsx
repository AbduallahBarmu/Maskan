import { MapArt } from '@/components/MapArt';

/** A single approximate-area circle for one listing. */
export function AreaMap() {
  return (
    <div className="mapbox">
      <MapArt />
      <div className="pin">
        <div className="zone" />
      </div>
    </div>
  );
}
