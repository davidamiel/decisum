// Browser-only sign-in substitute, loaded after the test Firebase client.

const getDocsFromServer=async()=>({docs:[]});
const sendPasswordResetEmail=async()=>{window.resetRequested=true};
const GoogleAuthProvider=class {};
const signInWithPopup=async()=>{window.googleRequested=true;throw Object.assign(new Error('Popup closed'),{code:'auth/popup-closed-by-user'})};
async function signInWithEmailAndPassword(){
  testing.signIn('A');
  for(const name of ['notes','saved','progress'])testing.deliver(name,[]);
  return {user:authMock.currentUser};
}
window.mock=testing;
setTimeout(()=>{if(!window.delaySession && !authMock.currentUser && testing.session)testing.signIn(null)},0);
