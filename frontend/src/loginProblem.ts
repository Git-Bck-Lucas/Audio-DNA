// Der Login laeuft ueber echte Seitenwechsel (App -> Spotify -> Backend -> App). Das
// Backend kann dem Frontend deshalb nur ueber die URL mitteilen, dass etwas schiefging.
// Gegenstueck: LOGIN_NOT_REGISTERED in backend/api/v1/spotify.py
export function readNotRegistered(): boolean {
  return new URLSearchParams(window.location.search).get('login') === 'not_registered'
}

// Ohne das bliebe der Hinweis nach jedem Neuladen und in geteilten Links stehen.
export function clearLoginParam(): void {
  const url = new URL(window.location.href)
  url.searchParams.delete('login')
  window.history.replaceState(null, '', url)
}
