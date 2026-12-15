// Required on every screen that shows CoinGecko data.
export default function Attribution({ compact = false }: { compact?: boolean }) {
  return (
    <a
      className={`cg-attribution${compact ? " compact" : ""}`}
      href="https://www.coingecko.com/en/api"
      target="_blank"
      rel="noopener noreferrer"
    >
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="8" cy="8" r="8" fill="#8dc63f" />
        <circle cx="10.2" cy="6.2" r="2.2" fill="#fff" />
        <circle cx="10.6" cy="6.2" r="1" fill="#1d1d1b" />
      </svg>
      <span>Data by CoinGecko API</span>
    </a>
  );
}
