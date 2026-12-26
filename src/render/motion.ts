/** Gerak kendaraan yang sudah diinterpolasi, dalam sumbu sim. */
export interface VehicleMotion {
  x: number;
  y: number;
  yaw: number;
  speed: number;
  slip: number;
  steerAngle: number;
  lean: number;
  forwardAccel: number;
  lateralAccel: number;
  heave: number;
  nose: number;
  /** Badan amblas sejauh ini sementara rodanya tetap di permukaan. */
  dip: number;
  /** Tinggi kendaraan terhadap aspal saat jatuh ke sungai. Tepat 0 selama di jalan. */
  drop: number;
}

/** Titik di tanah dan arah hadapnya, cukup untuk memusatkan bayangan. */
export type GroundFocus = Pick<VehicleMotion, 'x' | 'y' | 'yaw'>;
