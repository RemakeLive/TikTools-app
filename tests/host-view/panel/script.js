const profile = document.getElementById('profile');
const intensity = document.getElementById('intensity');
const preview = document.getElementById('preview');
const summary = document.getElementById('summary');

let count = 0;
profile.addEventListener('input', () => { summary.textContent = profile.value; });
intensity.addEventListener('input', () => { summary.textContent = intensity.value + '%'; });
preview.addEventListener('click', () => {
  count += 1;
  summary.textContent = profile.value + ' · ' + (intensity.value || '50') + '% · ' + count;
});
summary.textContent = 'Ready to preview';
