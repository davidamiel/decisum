// Test-only Firebase SDK substitute. Keep out of dist and the Pages artifact.
const authMock={currentUser:null};
const initializeApp=()=>({}),getAuth=()=>authMock,initializeFirestore=()=>({});
const persistentLocalCache=()=>({}),persistentMultipleTabManager=()=>({}),serverTimestamp=()=>Date.now();
const onAuthStateChanged=(_,listener)=>{testing.session=listener;return ()=>{}};
const collection=(_,u,uid,name)=>name;
const doc=(_,u,uid,name,id)=>[u,uid,name,id].join('/');
const onSnapshot=(name,options,next,error)=>{
  testing.watchers.set(name,{next,error});
  return ()=>testing.watchers.delete(name);
};
const writeBatch=()=>{
  const rows=[];
  return {
    set:(ref,value)=>rows.push({ref,value}),
    delete:ref=>rows.push({ref,remove:true}),
    async commit(){
      testing.writes.push(...rows);
      if(testing.failNext){testing.failNext=false;throw new Error('mock write failed')}
      for(const row of rows)if(row.remove)testing.cloud.delete(row.ref);else testing.cloud.set(row.ref,row.value);
    }
  };
};
const runTransaction=(_,fn)=>fn({
  get:async ref=>({data:()=>testing.cloud.get(ref)}),
  set:(ref,value)=>testing.cloud.set(ref,value)
});
const signOut=async()=>testing.signIn(null);
export const testing={
  writes:[],cloud:new Map(),watchers:new Map(),
  signIn(uid){authMock.currentUser=uid?{uid}:null;this.session(authMock.currentUser)},
  deliver(name,docs,metadata={}){
    this.watchers.get(name).next({metadata,docs:docs.map(value=>({data:()=>value}))});
  }
};
