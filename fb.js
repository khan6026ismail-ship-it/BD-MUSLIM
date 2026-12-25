const u='https://www.gstatic.com/firebasejs/11.0.2/firebase-';
const [{initializeApp},A,F]=await Promise.all(['app.js','auth.js','firestore.js'].map(x=>import(u+x)));
const app=initializeApp({projectId:'gen-lang-client-0852305872',appId:'1:777912330776:web:9b482d6de3fc27ddcd716d',apiKey:'AIzaSyB0Bng1Q-RNvJ9BRnluVZvO6jQS9QUo0CA',authDomain:'gen-lang-client-0852305872.firebaseapp.com'});
export const auth=A.getAuth(app),db=F.getFirestore(app,'ai-studio-android-islambd-0dead743-f72a-43f2-aef4-ab7977e171e2');
export {A,F};
