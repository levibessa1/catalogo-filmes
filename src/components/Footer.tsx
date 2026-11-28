export function Footer() {
  return (
    <footer className="footer">
      Dados: <a href="https://www.themoviedb.org" target="_blank" rel="noreferrer">TMDB</a>
      {' · '}Disponibilidade: <a href="https://www.justwatch.com/br" target="_blank" rel="noreferrer">JustWatch</a>
      <small>Este app usa a API do TMDB, mas não é endossado nem certificado pelo TMDB.</small>
    </footer>
  );
}
