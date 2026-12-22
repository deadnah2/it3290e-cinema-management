import type { RequestOptions } from '../api';
import type { Collection } from './models';

const paths: Record<Collection, string> = {
  movies: '/movies',
  products: '/products',
  genres: '/genres',
  cinemas: '/cinemas',
  seatTypes: '/seat-types',
  ticketTypes: '/ticket-types',
  vouchers: '/vouchers',
};

export function catalogPath(collection: Collection, read = false) {
  return read && collection === 'products' ? '/manage/products' : paths[collection];
}

export function save(path: string, body: object, id?: number): [string, RequestOptions] {
  return id === undefined ? [path, { body }] : [path + '/' + id, { method: 'PATCH', body }];
}

export function showtimePath(date: string, cinemaId?: number) {
  return '/manage/showtimes?from=' + date + '&to=' + date + (cinemaId ? '&cinemaId=' + cinemaId : '');
}
