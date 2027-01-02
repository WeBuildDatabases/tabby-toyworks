function paintToy(c,i,x,y,look,ghost,size){
 c.save();c.translate(x,y);c.scale(size,size);c.lineJoin='round';c.lineCap='round'
 if(look===1)c.rotate(.36)
 if(look===2)c.scale(1.2,.62)
 const ink='#25352f',red='#bf2927',gold='#ffc54b',white='#fff8da'
 function shape(color,path,w=1.3){c.fillStyle=ghost?'#dfedf6':look===3?'#bbb5a8':color;c.strokeStyle=ghost?'#356899':ink;c.lineWidth=w;c.fill(path);if(w)c.stroke(path)}
 function rect(col,x,y,w,h,r=1,stroke=1.2){let p=new Path2D();p.roundRect(x,y,w,h,r);shape(col,p,stroke)}
 function dot(col,x,y,r,w=1){let p=new Path2D();p.arc(x,y,r,0,7);shape(col,p,w)}
 function line(col,w,...a){c.strokeStyle=ghost?'#356899':col;c.lineWidth=w;c.beginPath();c.moveTo(a[0],a[1]);for(let k=2;k<a.length;k+=2)c.lineTo(a[k],a[k+1]);c.stroke()}
 if(i===0){
 for(const x of [-6,1])rect(ink,x,-9,5,9)
 rect(red,-10,-22,20,15,3);rect(white,-9,-12,18,3,0,0)
 rect('#ffd3a6',-7,-33,14,12,3);rect(ink,-9,-42,18,12,2);rect(gold,-9,-33,18,3,0,0)
 dot(gold,0,-37,2,0);for(const x of [-3,3]){dot(ink,x,-27,1,0);dot(gold,x,-17,1.5,0)}
 line(ink,1.5,-4,-23,0,-24,4,-23)
 }else if(i===1){
 for(const x of [-10,9]){dot(ink,x,-5,5);dot(red,x,-5,2,0)}
 shape(gold,new Path2D('M-18 -24 Q-10 -17 -3 -20 C-8 -38 15 -41 15 -25 Q15 -20 11 -18 Q18 -5 -4 -8 Q-18 -7 -18 -24Z'))
 shape('#ef7427',new Path2D('M13 -27L22 -24L13 -21Z'));dot(ink,8,-29,2,0)
 shape('#ed9323',new Path2D('M-11 -19Q0 -25 4 -16 Q-3 -9 -11 -19Z'),.8)
 }else if(i===2){
 const fur='#bb713e',cream='#ffda96'
 dot(fur,0,-13,11);dot(cream,0,-11,6,0)
 for(const k of [-1,1]){dot(fur,k*10,-33+(look===3?7:0),6);dot(cream,k*10,-33+(look===3?7:0),3,0);dot(fur,k*12,-15,5);dot(fur,k*8,-5,5)}
 dot(fur,0,-26,12);dot(cream,0,-22,6,0);dot(ink,0,-24,2.3,0)
 for(const k of [-1,1]){dot(ink,k*5,-28,1.7,0);rect(red,k*4-4,-18,8,5,2)}
 dot('#eead3b',0,-16,2,0)
 }else if(i===3){
 for(const [j,k,col] of [[-16,-16,red],[0,-16,'#22735f'],[-8,-32,'#de9224']]){rect(col,j,k,16,16,2);rect(white,j+3,k+3,10,10,1,0);dot(col,j+8,k+8,3,0)}
 }else{
 line(ink,2.5,-20,-1,16,-1,21,-5,21,-8)
 for(const k of [-12,11])line(ink,2.5,k,-10,k,-1)
 rect(red,-19,-17,37,8,3);rect(red,-20,-29,6,17,3)
 rect('#167259',-11,-30,22,13,1);rect(gold,-2,-30,4,13,0,0);line(gold,2,-8,-35,0,-30,7,-35)
 }
 c.restore()
}
