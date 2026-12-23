// Before the first picture, or a dark page starts with a white flash. The same as show() in
// src/app/lib/preferences.ts.
{
  const theme = localStorage.getItem('weer-theme')
  const device = matchMedia('(prefers-color-scheme: dark)').matches
  if (theme === 'dark' || (theme !== 'light' && device)) {
    document.documentElement.classList.add('dark')
    document.documentElement.style.colorScheme = 'dark'
  }
}
