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
      <p>
        Overpass dan 20 huruf papan toko, SIL Open Font License 1.1. Permanent Marker, Apache License 2.0.
      </p>
    </section>
    <section class={styles.group}>
      <h3>Foto di papan toko</h3>
      <p>
        Kain pecel lele:{' '}
        <a href="https://www.flickr.com/photos/10345599@N03/49042684677" target="_blank" rel="noreferrer">
          Francisco Anzola
        </a>
        , CC BY 2.0. Foto makanan: Cendy00, Penikmat Senja, Nasywaaf, Librarean, Firzafp, dan Abdul Hanif
        Arromy, CC BY 4.0, lewat Wikimedia Commons. Semuanya dipotong dan diwarnai ulang. Nama tokonya rekaan.
      </p>
    </section>
    <section class={styles.group}>
      <h3>Bunyi dan ikon peta</h3>
      <p>
        Bunyi tempat sampah, tiang, dan daun:{' '}
        <a href="https://commons.wikimedia.org/wiki/Category:Gravity_Sound" target="_blank" rel="noreferrer">
          Gravity Sound
        </a>
        , CC BY 4.0, dipotong dan dicampur. Bunyi lain dari SSE Library, Red Library, Gold Tape, dan Joseph
        Sardin (BigSoundBank), CC0. Ikon tempat dari Maki, CC0.
      </p>
    </section>
  </Panel>
);
