// Sample data for the examples. Posters are coloured blocks so the demo works offline.
export const films = [
  { title: 'Kuzey Yıldızı', year: 2021, genre: 'Dram', color: '#5b7db1' },
  { title: 'Gece Treni', year: 2019, genre: 'Gerilim', color: '#8a5bb1' },
  { title: 'Şehrin Işıkları', year: 2023, genre: 'Komedi', color: '#b17d5b' },
  { title: 'Sessiz Dağlar', year: 2018, genre: 'Belgesel', color: '#5bb18a' },
  { title: 'Çöl Rüzgârı', year: 2022, genre: 'Macera', color: '#b15b6f' },
  { title: 'İkinci Bahar', year: 2020, genre: 'Romantik', color: '#5ba6b1' },
  { title: 'Ağaçların Altında Uzun Bir Yaz', year: 2017, genre: 'Aile', color: '#9bb15b' },
  { title: 'Son Durak', year: 2024, genre: 'Bilim kurgu', color: '#6f6fb1' },
];

const escape = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export const cardHTML = (film) => `
  <article class="card">
    <div class="poster" data-sk style="background:${film.color}"></div>
    <h3 class="title" data-sk>${escape(film.title)}</h3>
    <p class="meta" data-sk>${film.year} · ${escape(film.genre)}</p>
  </article>`.trim();

export const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
