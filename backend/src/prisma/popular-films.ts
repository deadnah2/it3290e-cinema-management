import type { AgeRating } from '@prisma/client';

const genreNames = {
  action: 'Hành động',
  adventure: 'Phiêu lưu',
  animation: 'Hoạt hình',
  comedy: 'Hài',
  horror: 'Kinh dị',
  romance: 'Tình cảm',
  drama: 'Tâm lý',
  scienceFiction: 'Khoa học viễn tưởng',
} as const;

type Film = {
  title: string;
  poster: string;
  durationMin: number;
  ageRating: AgeRating;
  director: string;
  genres: (keyof typeof genreNames)[];
  description: string;
  language?: string;
  comingSoon?: boolean;
};

const films: Film[] = [
  {
    title: 'Interstellar',
    poster: 'yQvGrMoipbRoddT0ZR8tPoR7NfX.jpg',
    durationMin: 169,
    ageRating: 'T13',
    director: 'Christopher Nolan',
    genres: ['adventure', 'drama', 'scienceFiction'],
    description:
      'A former pilot leaves his family behind to search for a new home for humanity.',
  },
  {
    title: 'Inception',
    poster: 'ljsZTbVsrQSqZgWeep2B1QiDKuh.jpg',
    durationMin: 148,
    ageRating: 'T13',
    director: 'Christopher Nolan',
    genres: ['action', 'scienceFiction'],
    description:
      'A thief who works inside dreams takes on a job that requires planting an idea instead of stealing one.',
  },
  {
    title: 'Barbie',
    poster: 'iuFNMS8U5cb6xfzi51Dbkovj7vM.jpg',
    durationMin: 114,
    ageRating: 'T13',
    director: 'Greta Gerwig',
    genres: ['comedy', 'adventure'],
    description:
      'Barbie and Ken travel from Barbieland to the real world, where neither gets quite what they expected.',
  },
  {
    title: 'Oppenheimer',
    poster: '8Gxv8gSFCU0XGDykEGv7zR1n2ua.jpg',
    durationMin: 181,
    ageRating: 'T18',
    director: 'Christopher Nolan',
    genres: ['drama'],
    description:
      'A physicist leads the Manhattan Project and faces the consequences of the weapon it creates.',
  },
  {
    title: 'Dune: Part Two',
    poster: '6izwz7rsy95ARzTR3poZ8H6c5pp.jpg',
    durationMin: 167,
    ageRating: 'T13',
    director: 'Denis Villeneuve',
    genres: ['scienceFiction', 'adventure'],
    description:
      'Paul Atreides joins the Fremen and must decide what he is willing to sacrifice to change Arrakis.',
  },
  {
    title: 'Inside Out 2',
    poster: 'vpnVM9B6NMmQpWeZvzLvDESb2QY.jpg',
    durationMin: 97,
    ageRating: 'P',
    director: 'Kelsey Mann',
    genres: ['animation', 'adventure', 'comedy'],
    description:
      'As Riley enters her teens, Anxiety arrives and challenges how her emotions work together.',
  },
  {
    title: 'Top Gun: Maverick',
    poster: 'n0YuM4f5lvGAP6MAW2kBIzugXnc.jpg',
    durationMin: 131,
    ageRating: 'T13',
    director: 'Joseph Kosinski',
    genres: ['action', 'drama'],
    description:
      'Maverick returns to train a new generation of pilots for a mission that pushes them all to their limits.',
  },
  {
    title: 'Avengers: Endgame',
    poster: 'jtDv3lCnST0fZRvdYFwR5CVwK2x.jpg',
    durationMin: 181,
    ageRating: 'T13',
    director: 'Anthony Russo and Joe Russo',
    genres: ['action', 'adventure', 'scienceFiction'],
    description:
      'The surviving Avengers make one last attempt to reverse what Thanos did.',
  },
  {
    title: 'Coco',
    poster: '6Ryitt95xrO8KXuqRGm1fUuNwqF.jpg',
    durationMin: 105,
    ageRating: 'P',
    director: 'Lee Unkrich',
    genres: ['animation', 'adventure'],
    description:
      'A young musician enters the Land of the Dead and learns why his family gave up music.',
  },
  {
    title: 'The Dark Knight',
    poster: 'qJ2tW6WMUDux911r6m7haRef0WH.jpg',
    durationMin: 152,
    ageRating: 'T13',
    director: 'Christopher Nolan',
    genres: ['action', 'drama'],
    description:
      'Batman, Jim Gordon and Harvey Dent confront the Joker as he turns Gotham against itself.',
  },
  {
    title: 'Spider-Man: Into the Spider-Verse',
    poster: 'iiZZdoQBEYBv6id8su7ImL0oCbD.jpg',
    durationMin: 117,
    ageRating: 'P',
    director: 'Bob Persichetti, Peter Ramsey and Rodney Rothman',
    genres: ['animation', 'action', 'adventure'],
    description:
      'Brooklyn teenager Miles Morales becomes Spider-Man and meets other heroes from across the multiverse.',
  },
  {
    title: 'Crazy Rich Asians',
    poster: '1XxL4LJ5WHdrcYcihEZUCgNCpAW.jpg',
    durationMin: 121,
    ageRating: 'T13',
    director: 'Jon M. Chu',
    genres: ['comedy', 'romance'],
    description:
      'Rachel travels to Singapore with her boyfriend and discovers what it means to meet his very wealthy family.',
  },
  {
    title: 'Parasite',
    poster: '7IiTTgloJzvGI1TAYymCfbfl3vT.jpg',
    durationMin: 132,
    ageRating: 'T18',
    director: 'Bong Joon Ho',
    genres: ['drama', 'comedy'],
    language: 'Korean',
    description:
      'Members of a struggling family find work in the same wealthy household, where a secret threatens their plans.',
  },
  {
    title: 'The Batman',
    poster: '74xTEgt7R36Fpooo50r9T25onhq.jpg',
    durationMin: 176,
    ageRating: 'T16',
    director: 'Matt Reeves',
    genres: ['action', 'drama'],
    description:
      'A trail of riddles leads a young Batman into the corruption at the heart of Gotham.',
  },
  {
    title: 'The Super Mario Bros. Movie',
    poster: 'qNBAXBIQlnOThrVvA6mA2B5ggV6.jpg',
    durationMin: 92,
    ageRating: 'P',
    director: 'Aaron Horvath and Michael Jelenic',
    genres: ['animation', 'adventure', 'comedy'],
    description:
      'Mario journeys through the Mushroom Kingdom in search of Luigi and runs into Bowser along the way.',
  },
  {
    title: 'La La Land',
    poster: 'uDO8zWDhfWwoFdKS4fzkUJt0Rf0.jpg',
    durationMin: 128,
    ageRating: 'T13',
    director: 'Damien Chazelle',
    genres: ['romance', 'drama', 'comedy'],
    description:
      'An aspiring actor and a jazz pianist fall for each other while pursuing their careers in Los Angeles.',
  },
  {
    title: 'Everything Everywhere All at Once',
    poster: 'u68AjlvlutfEIcpmbYpKcdi09ut.jpg',
    durationMin: 139,
    ageRating: 'T16',
    director: 'Daniel Kwan and Daniel Scheinert',
    genres: ['action', 'adventure', 'scienceFiction'],
    description:
      'A laundromat owner discovers thousands of lives she might have lived, just as her family and business reach a crisis.',
  },
  {
    title: 'Get Out',
    poster: 'tFXcEccSQMf3lfhfXKSU9iRBpa3.jpg',
    durationMin: 104,
    ageRating: 'T18',
    director: 'Jordan Peele',
    genres: ['horror'],
    description:
      'A weekend with his girlfriend’s family turns sinister as Chris realizes the other guests know more than they let on.',
  },
  {
    title: 'A Quiet Place',
    poster: 'nAU74GmpUk7t5iklEp3bufwDq4n.jpg',
    durationMin: 90,
    ageRating: 'T16',
    director: 'John Krasinski',
    genres: ['horror', 'drama', 'scienceFiction'],
    description:
      'A family lives in near silence to avoid creatures that hunt by sound.',
  },
  {
    title: 'Hereditary',
    poster: '4GFPuL14eXi66V96xBWY73Y9PfR.jpg',
    durationMin: 127,
    ageRating: 'T18',
    director: 'Ari Aster',
    genres: ['horror'],
    description:
      'After a death in the family, an artist uncovers disturbing connections between her mother and the events unfolding at home.',
  },
  {
    title: 'Mad Max: Fury Road',
    poster: 'ulcAi4dKpAjHwYGS08vNyx9H6I9.jpg',
    durationMin: 120,
    ageRating: 'T16',
    director: 'George Miller',
    genres: ['action', 'adventure', 'scienceFiction'],
    description:
      'Max joins Furiosa on a high-speed escape across a desert ruled by a tyrant.',
  },
  {
    title: 'About Time',
    poster: 'ls6zswrOZVhCXQBh96DlbnLBajM.jpg',
    durationMin: 123,
    ageRating: 'T16',
    director: 'Richard Curtis',
    genres: ['romance', 'drama'],
    description:
      'Tim can revisit moments in his own life, but even time travel cannot give him everything he wants.',
  },
  {
    title: 'Your Name.',
    poster: 'vfJFJPepRKapMd5G2ro7klIRysq.jpg',
    durationMin: 106,
    ageRating: 'P',
    director: 'Makoto Shinkai',
    genres: ['animation', 'romance', 'drama'],
    language: 'Japanese',
    description:
      'Two teenagers who have never met begin waking up in each other’s lives.',
  },
  {
    title: 'Whiplash',
    poster: '7fn624j5lj3xTme2SgiLCeuedmO.jpg',
    durationMin: 107,
    ageRating: 'T16',
    director: 'Damien Chazelle',
    genres: ['drama'],
    description:
      'An ambitious jazz drummer struggles to win the approval of a demanding instructor.',
  },
  {
    title: 'The Grand Budapest Hotel',
    poster: 'eWdyYQreja6JGCzqHWXpWHDrrPo.jpg',
    durationMin: 100,
    ageRating: 'T16',
    director: 'Wes Anderson',
    genres: ['comedy', 'drama'],
    description:
      'A concierge and his new lobby boy are drawn into a dispute over a fortune and a valuable painting.',
  },
  {
    title: 'Spider-Man: Across the Spider-Verse',
    poster: '8Vt6mWEReuy4Of61Lnj5Xj704m8.jpg',
    durationMin: 140,
    ageRating: 'P',
    director: 'Joaquim Dos Santos, Kemp Powers and Justin K. Thompson',
    genres: ['animation', 'action', 'adventure'],
    description:
      'Miles meets a society of Spider-People and challenges its rules about what heroes have to lose.',
    comingSoon: true,
  },
  {
    title: 'John Wick: Chapter 4',
    poster: 'vZloFAK7NmvMGKE7VkF5UHaz0I.jpg',
    durationMin: 169,
    ageRating: 'T18',
    director: 'Chad Stahelski',
    genres: ['action'],
    description:
      'John Wick sees a chance to win his freedom, but taking it means facing the High Table again.',
    comingSoon: true,
  },
  {
    title: 'Wicked',
    poster: 'xDGbZ0JJ3mYaGKy4Nzd9Kph6M9L.jpg',
    durationMin: 160,
    ageRating: 'P',
    director: 'Jon M. Chu',
    genres: ['drama', 'romance'],
    description:
      'Two students in Oz become unlikely friends before the kingdom comes to know them as its most famous witches.',
    comingSoon: true,
  },
  {
    title: 'Knives Out',
    poster: 'pThyQovXQrw2m0s9x82twj48Jq4.jpg',
    durationMin: 130,
    ageRating: 'T13',
    director: 'Rian Johnson',
    genres: ['comedy'],
    description:
      'Detective Benoit Blanc questions a quarrelsome family after a crime novelist dies at his own estate.',
    comingSoon: true,
  },
  {
    title: 'A Quiet Place: Day One',
    poster: 'hU42CRk14JuPEdqZG3AWmagiPAP.jpg',
    durationMin: 99,
    ageRating: 'T16',
    director: 'Michael Sarnoski',
    genres: ['horror', 'scienceFiction'],
    description:
      'A woman and her cat try to cross New York as creatures that hunt by sound invade the city.',
    comingSoon: true,
  },
];

export const popularFilms = films.map(({ poster, genres, ...film }) => ({
  ...film,
  language: film.language ?? 'Tiếng Anh',
  posterUrl: 'https://media.themoviedb.org/t/p/w500/' + poster,
  genres: genres.map((genre) => genreNames[genre]),
}));
