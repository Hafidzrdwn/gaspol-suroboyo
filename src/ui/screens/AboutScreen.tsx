import { Panel } from '../components/Panel';
import { closePanel } from '../gameState';
import styles from './Sheet.module.css';

export const AboutScreen = () => (
  <Panel title="Tentang" onClose={closePanel}>
    <section class={styles.group}>
      <p>
        Gaspol Suroboyo mengajakmu keliling Surabaya lewat jalan aslinya, pakai motor dan mobil. Nama dan
        bentuk kendaraannya rekaan.
      </p>
    </section>
    <section class={styles.group}>
      <h3>Data peta</h3>
      <p>
        ©{' '}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
          kontributor OpenStreetMap
        </a>
        , lisensi ODbL 1.0. Data peta yang sudah diolah untuk permainan ini dibagikan dengan lisensi yang
        sama.
      </p>
    </section>
    <section class={styles.group}>
      <h3>Huruf</h3>
      <p>Overpass, SIL Open Font License 1.1.</p>
    </section>
  </Panel>
);
