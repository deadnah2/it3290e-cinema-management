import { AgeRating } from '@prisma/client';

export interface FilmSeed {
  title: string;
  director: string;
  description?: string;
  language: string;
  genres: string[];
  durationMin: number;
  ageRating: AgeRating;
  releaseOffset: number;
  posterUrl?: string;
}

export const demoFilms: FilmSeed[] = [
  {
    title: 'Sintel',
    director: 'Colin Levy',
    description:
      'A young traveller crosses a frozen world in search of the dragon she once rescued.',
    language: 'English',
    genres: ['Hoạt hình', 'Phiêu lưu'],
    durationMin: 15,
    ageRating: AgeRating.T13,
    releaseOffset: -25,
    posterUrl: '/posters/sintel.jpg',
  },
  {
    title: 'Spring',
    director: 'Andy Goralczyk',
    description:
      'A shepherd girl and her dog face ancient spirits to bring a new season to their valley.',
    language: 'No dialogue',
    genres: ['Hoạt hình', 'Phiêu lưu'],
    durationMin: 8,
    ageRating: AgeRating.P,
    releaseOffset: -18,
    posterUrl: '/posters/spring.jpg',
  },
  {
    title: 'Sprite Fright',
    director: 'Matthew Luhn',
    description:
      'A group of teenagers discover that the tiny creatures in a remote forest have a darker side.',
    language: 'English',
    genres: ['Hoạt hình', 'Kinh dị', 'Hài'],
    durationMin: 11,
    ageRating: AgeRating.T13,
    releaseOffset: -17,
    posterUrl: '/posters/sprite-fright.jpg',
  },
  {
    title: 'Big Buck Bunny',
    director: 'Sacha Goedegebure',
    description:
      'A gentle rabbit devises a clever response to three troublemakers in his forest.',
    language: 'No dialogue',
    genres: ['Hoạt hình', 'Hài'],
    durationMin: 10,
    ageRating: AgeRating.P,
    releaseOffset: -16,
    posterUrl: '/posters/big-buck-bunny.jpg',
  },
  {
    title: 'Charge',
    director: 'Hjalti Hjálmarsson',
    description:
      'In a world short on energy, a man breaks into a battery factory guarded by a security droid.',
    language: 'No dialogue',
    genres: ['Hoạt hình', 'Khoa học viễn tưởng', 'Hành động'],
    durationMin: 4,
    ageRating: AgeRating.T13,
    releaseOffset: -15,
    posterUrl: '/posters/charge.jpg',
  },
  {
    title: 'Tears of Steel',
    director: 'Ian Hubert',
    description:
      'A team in a futuristic Amsterdam stages an unlikely experiment to save the city from robots.',
    language: 'English',
    genres: ['Khoa học viễn tưởng', 'Hành động'],
    durationMin: 12,
    ageRating: AgeRating.T13,
    releaseOffset: 10,
    posterUrl: '/posters/tears-of-steel.png',
  },
];
