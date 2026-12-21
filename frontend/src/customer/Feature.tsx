import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, ChevronLeft, ChevronRight, Clock3, Play, Ticket, X } from 'lucide-react';
import type { Movie } from '../api';
import { dateOnly } from '../format';
import { Poster } from '../ui';
import { useLanguage } from './locale';
import { synopsis } from './synopses';
import { trailerSource } from './rules';

export function Trailer({ film }: { film: Movie }) {
  const { t } = useLanguage();
  const dialog = useRef<HTMLDialogElement>(null);
  const [play, setPlay] = useState(false);
  const source = trailerSource(film.trailerUrl);
  const title = t('Watch trailer', 'Xem trailer');
  if (!source || source.kind === 'link') {
    const href =
      source?.url ??
      'https://www.youtube.com/results?search_query=' + encodeURIComponent(film.title + ' official trailer');
    return (
      <a href={href} target="_blank" rel="noreferrer" className="button secondary">
        {source ? title : t('Find trailer', 'Tìm trailer')} <ArrowUpRight size={16} />
      </a>
    );
  }
  return (
    <>
      <button
        type="button"
        className="button secondary"
        onClick={() => {
          setPlay(true);
          dialog.current?.showModal();
        }}
      >
        <Play size={16} fill="currentColor" />
        {title}
      </button>
      <dialog className="trailer" ref={dialog} aria-label={title} onClose={() => setPlay(false)}>
        <header>
          <strong>{film.title}</strong>
          <button aria-label={t('Close', 'Đóng')} onClick={() => dialog.current?.close()}>
            <X />
          </button>
        </header>
        {play &&
          (source.kind === 'embed' ? (
            <iframe
              src={source.url}
              title={film.title}
              allow="autoplay; encrypted-media; picture-in-picture"
              allowFullScreen
            />
          ) : (
            <video src={source.url} autoPlay controls playsInline />
          ))}
      </dialog>
    </>
  );
}

export function Feature({
  films,
  upcoming,
  link,
}: {
  films: Movie[];
  upcoming: boolean;
  link: (film: Movie) => string;
}) {
  const { t, vi, label } = useLanguage();
  const [position, setPosition] = useState(0);
  const [start, touch] = useState<number>();
  const index = position % films.length;
  const film = films[index];
  const step = (delta: number) => setPosition((index + delta + films.length) % films.length);
  if (!film) return null;
  return (
    <section className="spotlight" aria-label={t('Featured films', 'Phim nổi bật')}>
      <div className="container-xl feature-inner">
        <div className="feature-copy" aria-live="polite">
          <div className="overline">
            <span />
            {upcoming ? t('Coming soon', 'Sắp ra mắt') : t('In the spotlight', 'Phim nổi bật')}
          </div>
          <h1>{film.title}</h1>
          <div className="meta">
            <span className="pill">{film.ageRating}</span>
            <span>
              <Clock3 size={15} />
              {film.durationMin} {t('min', 'phút')}
            </span>
            <span>{film.genres.map((g) => label(g.name)).join(' · ')}</span>
            {upcoming && <span>{dateOnly(film.releaseDate)}</span>}
          </div>
          <p>{synopsis(film.description, vi)}</p>
          <div className="actions">
            <Link className="button primary" to={link(film) + '#lich-chieu'}>
              <Ticket size={19} />
              {t('Showtimes', 'Xem lịch chiếu')}
            </Link>
            <Link className="button secondary" to={link(film)}>
              {t('Movie details', 'Chi tiết phim')} <ArrowUpRight size={16} />
            </Link>
          </div>
        </div>
        <div
          className="feature-art"
          onTouchStart={(e) => touch(e.touches[0].clientX)}
          onTouchEnd={(e) => {
            const dx = e.changedTouches[0].clientX - (start ?? 0);
            if (Math.abs(dx) > 45) step(dx > 0 ? -1 : 1);
            touch(undefined);
          }}
        >
          {(films.length >= 3 ? [-1, 1, 0] : [0]).map((offset) => {
            const item = films[(index + films.length + offset) % films.length];
            const image = <Poster title={item.title} src={item.posterUrl} decorative eager />;
            return offset === 0 ? (
              <Link key={item.movieId} className="lead" aria-label={item.title} to={link(item)}>
                {image}
              </Link>
            ) : (
              <button
                type="button"
                key={item.movieId}
                className={offset < 0 ? 'behind left' : 'behind right'}
                onClick={() => step(offset)}
                aria-label={item.title}
              >
                {image}
              </button>
            );
          })}
        </div>
        {films.length > 1 && (
          <div className="feature-buttons">
            <button type="button" aria-label={t('Previous film', 'Phim trước')} onClick={() => step(-1)}>
              <ChevronLeft size={17} />
            </button>
            {films.map((f, i) => (
              <button
                type="button"
                className="slide-dot"
                key={f.movieId}
                aria-label={t('Show ', 'Hiện ') + f.title}
                aria-pressed={index === i}
                onClick={() => setPosition(i)}
              >
                <span />
              </button>
            ))}
            <button type="button" aria-label={t('Next film', 'Phim tiếp theo')} onClick={() => step(1)}>
              <ChevronRight size={17} />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
