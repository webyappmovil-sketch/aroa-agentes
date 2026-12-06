window.AROA_SUPER_ADMIN_EMAIL = 'webyappmovil@gmail.com'; // tu correo completo

const firebaseConfig = {
    apiKey: "AIzaSyCwJ08kzIdJ99gW5ERewA2ThdZb9VlWoZ8",
  authDomain: "aroa-agentes-247.firebaseapp.com",
  projectId: "aroa-agentes-247",
  storageBucket: "aroa-agentes-247.firebasestorage.app",
  messagingSenderId: "121710126532",
  appId: "1:121710126532:web:99454990d671ffd5e93091"
};

firebase.initializeApp(firebaseConfig);
window.aroaAuth = firebase.auth();
window.aroaDb = firebase.firestore();

window.aroaFormatDateKey = function(dateObj) {
  const d = dateObj || new Date();
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
};

window.aroaFormatTime = function(dateObj) {
  const d = dateObj || new Date();
  return d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
};
