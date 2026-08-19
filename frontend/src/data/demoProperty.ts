/** Isolated demo listing. Used only when the property API has no HTTP response. */
export const DEMO_PROPERTY = {
  _id: 'aaaaaaaaaaaaaaaaaaaaaaaa',
  title: 'Demo: Jardins Residence',
  location: 'Alameda Santos, 1437, Sao Paulo, SP',
  price: 2_500_000,
  image: ['https://images.unsplash.com/photo-1622015663381-d2e05ae91b72?w=1200'],
  beds: 3,
  baths: 2,
  sqm: 142,
  type: 'Apartment',
  availability: 'sale',
  description:
    'Local demo listing used when the property API cannot be reached. Registering this record writes to Polygon Amoy PropertyRegistry.',
  amenities: ['Pool', 'Gym', 'Doorman'],
  phone: '+55 11 0000-0000',
  googleMapLink: '',
};

export const DEMO_BANNER =
  'Property API unreachable — showing a local demo listing for the blockchain walkthrough.';
