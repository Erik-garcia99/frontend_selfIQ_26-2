import CustomerSearchScreen from './CustomerSearchScreen';

// Misma presentación, ubicación y guía; solo cambia la fuente del listado.
export default function CustomerFavoritesScreen(props) {
  return <CustomerSearchScreen {...props} favoritesOnly />;
}
