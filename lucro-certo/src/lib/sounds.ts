
const SOUND_URLS = {
  success: 'https://assets.mixkit.co/active_storage/sfx/2568/2568-preview.mp3',
  click: 'https://assets.mixkit.co/active_storage/sfx/2568/2568-preview.mp3',
  softClick: 'https://assets.mixkit.co/active_storage/sfx/2568/2568-preview.mp3',
  type: 'https://assets.mixkit.co/active_storage/sfx/2568/2568-preview.mp3',
  delete: 'https://assets.mixkit.co/active_storage/sfx/2568/2568-preview.mp3',
  celebration: 'https://assets.mixkit.co/active_storage/sfx/2568/2568-preview.mp3',
  pop: 'https://assets.mixkit.co/active_storage/sfx/2568/2568-preview.mp3',
  cash: 'https://assets.mixkit.co/active_storage/sfx/2568/2568-preview.mp3',
  error: 'https://assets.mixkit.co/active_storage/sfx/2568/2568-preview.mp3',
  switch: 'https://assets.mixkit.co/active_storage/sfx/2568/2568-preview.mp3',
  notification: 'https://assets.mixkit.co/active_storage/sfx/2568/2568-preview.mp3',
  woosh: 'https://assets.mixkit.co/active_storage/sfx/2568/2568-preview.mp3',
  sparkle: 'https://assets.mixkit.co/active_storage/sfx/2568/2568-preview.mp3',
  ting: 'https://assets.mixkit.co/active_storage/sfx/2568/2568-preview.mp3'
};

export const playSound = (type: keyof typeof SOUND_URLS) => {
  try {
    const audio = new Audio(SOUND_URLS[type]);
    audio.volume = 0.3; // Low volume for UI sounds
    audio.play().catch(e => console.log('Sound play blocked by browser policy:', e));
  } catch (error) {
    console.error('Error playing sound:', error);
  }
};
