// 自动布局与候选评分；不读取全局 UI 或存档。
const nodeKey = (type, id) => type === 'player' ? `p_${id}` : `n_${id}`;

function galaxyLayout(sim,nodes,links,context) {
  const { canvas, relations } = context;
  const ctx=canvas?.getContext('2d');
  if(!ctx||!nodes.length) return;

  const dims=new Map();
  const adjacency=new Map(nodes.map(n=>[n.id,new Set()]));
  const lengths=new Map();
  const pairKey=(a,b)=>JSON.stringify([a,b].sort());

  ctx.save();
  ctx.font='bold 14px sans-serif';
  for(const n of nodes) {
    dims.set(n.id,{
      w:Math.max(40,ctx.measureText(n.name).width+24),h:32
    });
  }
  for(const [a,b] of links) {
    if(a===b||!adjacency.has(a)||!adjacency.has(b)) continue;
    adjacency.get(a).add(b);
    adjacency.get(b).add(a);
  }
  ctx.font='bold 12px sans-serif';
  for(const r of relations) {
    const a=nodeKey(r.fromType,r.fromId);
    const b=nodeKey(r.toType,r.toId);
    if(a===b||!dims.has(a)||!dims.has(b)) continue;
    const key=pairKey(a,b);
    const length=(dims.get(a).w+dims.get(b).w)/2+
      ctx.measureText(String(r.label||'')).width+125;
    lengths.set(key,Math.max(length,lengths.get(key)||0));
  }
  ctx.restore();

  const degree=new Map(
    nodes.map(n=>[n.id,adjacency.get(n.id).size])
  );
  const remaining=new Set(nodes.map(n=>n.id));
  const components=[];
  while(remaining.size) {
    const seed=remaining.values().next().value;
    const queue=[seed],ids=[];
    remaining.delete(seed);
    for(let i=0;i<queue.length;i++) {
      const id=queue[i];
      ids.push(id);
      for(const k of adjacency.get(id)) {
        if(remaining.delete(k)) queue.push(k);
      }
    }
    components.push(ids);
  }
  components.sort((a,b)=>b.length-a.length);

  const packed=[];
  for(const ids of components) {
    const sorted=ids.slice().sort((a,b)=>
      degree.get(b)-degree.get(a)||a.localeCompare(b)
    );
    const hub=sorted[0];
    const maxDegree=Math.max(1,degree.get(hub));
    const depth=new Map([[hub,0]]);
    const parent=new Map();
    const queue=[hub];

    for(let i=0;i<queue.length;i++) {
      const next=[...adjacency.get(queue[i])].sort((a,b)=>
        degree.get(b)-degree.get(a)||a.localeCompare(b)
      );
      for(const k of next) {
        if(depth.has(k)) continue;
        depth.set(k,depth.get(queue[i])+1);
        parent.set(k,queue[i]);
        queue.push(k);
      }
    }

    // Give each branch its own angular sector.
    const children=new Map(ids.map(id=>[id,[]]));
    for(const [id,p] of parent) children.get(p).push(id);
    const weights=new Map();
    for(let i=queue.length-1;i>=0;i--) {
      const id=queue[i];
      weights.set(id,Math.max(
        1,children.get(id).reduce((s,k)=>s+weights.get(k),0)
      ));
    }

    const angles=new Map([[hub,-Math.PI/2]]);
    const sectors=new Map([[hub,{
      start:-Math.PI/2,end:Math.PI*1.5
    }]]);
    for(const id of queue) {
      const list=relShuffleBranches(children.get(id));
      const sector=sectors.get(id);
      let cursor=sector.start;
      const total=list.reduce((s,k)=>s+weights.get(k),0)||1;
      for(const k of list) {
        const span=(sector.end-sector.start)*weights.get(k)/total;
        angles.set(k,cursor+span/2+(Math.random()-.5)*span*.28);
        sectors.set(k,{start:cursor,end:cursor+span});
        cursor+=span;
      }
    }

    // More nodes require a wider outer ring.
    const outerRadius=Math.max(
      340,
      Math.sqrt(ids.length)*125,
      ids.filter(id=>degree.get(id)<=1)
        .reduce((s,id)=>s+dims.get(id).w+80,0)/(Math.PI*2)
    );
    const targetRadius=new Map();
    const positions=new Map();

    for(const id of queue) {
      if(id===hub) {
        targetRadius.set(id,0);
        positions.set(id,{x:0,y:0,vx:0,vy:0});
        continue;
      }
      const d=degree.get(id);
      const low=d<=1;
      const importance=d/maxDegree;
      const layer=depth.get(id);
      let radius=low
        ?Math.min(240,outerRadius*.55)+(layer-1)*100
        :Math.max(190,(1-importance)*outerRadius*.75)+
          (layer-1)*120;

      const p=parent.get(id);
      const edgeLength=lengths.get(pairKey(id,p))||220;
      radius=Math.max(
        radius,(targetRadius.get(p)||0)+edgeLength*.65
      );
      radius*=.92+Math.random()*.16;
        targetRadius.set(id,radius);
      const angle=angles.get(id);
      positions.set(id,{
        x:Math.cos(angle)*radius,
        y:Math.sin(angle)*radius,vx:0,vy:0
      });
    }

    const pairs=[];
    const seen=new Set();
    for(const a of ids) {
      for(const b of adjacency.get(a)) {
        const key=pairKey(a,b);
        if(seen.has(key)) continue;
        seen.add(key);
        pairs.push([a,b,lengths.get(key)||220]);
      }
    }

    // Relax only when auto-layout is requested.
    // No physics is added to idle or drag rendering.
    const deadline=performance.now()+Math.min(
      300,80+ids.length*3
    );
    for(let step=0;step<150;step++) {
      if(performance.now()>deadline) break;

      for(let i=0;i<ids.length;i++) {
        for(let j=i+1;j<ids.length;j++) {
          const ai=ids[i],bi=ids[j];
          const a=positions.get(ai),b=positions.get(bi);
          let dx=b.x-a.x,dy=b.y-a.y;
          let distance=Math.hypot(dx,dy);
          if(distance<.01) {
            const angle=(i+j+1)*2.399963;
            dx=Math.cos(angle);dy=Math.sin(angle);distance=1;
          }
          let force=Math.min(
            12,22000/Math.max(400,distance*distance)
          );
          const minX=(dims.get(ai).w+dims.get(bi).w)/2+70;
          if(Math.abs(dx)<minX&&Math.abs(dy)<100) force+=16;
          a.vx-=dx/distance*force;
          a.vy-=dy/distance*force;
          b.vx+=dx/distance*force;
          b.vy+=dy/distance*force;
        }
      }

      for(const [ai,bi,length] of pairs) {
        const a=positions.get(ai),b=positions.get(bi);
        const dx=b.x-a.x,dy=b.y-a.y;
        const distance=Math.hypot(dx,dy)||1;
        // Leaf links do not pull peripheral nodes back to the center.
        const leaf=degree.get(ai)<=1||degree.get(bi)<=1;
        const force=(distance-length)*(leaf?.045:.015);
        a.vx+=dx/distance*force;
        a.vy+=dy/distance*force;
        b.vx-=dx/distance*force;
        b.vy-=dy/distance*force;
      }

      for(const id of ids) {
        const p=positions.get(id);
        if(id===hub) {
          p.x=0;p.y=0;p.vx=0;p.vy=0;
          continue;
        }

        const radius=Math.hypot(p.x,p.y)||1;
        const desired=targetRadius.get(id);
        const low=degree.get(id)<=1;
        // Low-degree nodes strongly retain their outer placement.
        const radial=(desired-radius)*(low?.004:.015);
        p.vx+=p.x/radius*radial;
        p.vy+=p.y/radius*radial;

        // Keep branches separated without rigidly fixing coordinates.
        const angle=angles.get(id);
        const tx=Math.cos(angle)*desired;
        const ty=Math.sin(angle)*desired;
        p.vx+=(tx-p.x)*.002;
        p.vy+=(ty-p.y)*.002;

        const speed=Math.hypot(p.vx,p.vy);
        if(speed>14) {
          p.vx*=14/speed;p.vy*=14/speed;
        }
        p.x+=p.vx;p.y+=p.vy;
        p.vx*=.6;p.vy*=.6;

        /* Low-degree nodes have no minimum outer radius. */
      }
    }

    // HOUSE_DM_REL_LOCAL_CENTERS_V1
    // Secondary hubs sit among their direct neighbors.
    // Only runs during explicit auto-layout.
    const secondaryHubs=ids.filter(id=>
      id!==hub&&degree.get(id)>=3
    ).sort((a,b)=>
      degree.get(b)-degree.get(a)||a.localeCompare(b)
    );

    const hubOrigins=new Map(secondaryHubs.map(id=>{
      const p=positions.get(id);
      return [id,{x:p.x,y:p.y}];
    }));

    for(let pass=0;pass<18;pass++) {
      const proposals=new Map();

      for(const id of secondaryHubs) {
        const neighbors=[...adjacency.get(id)].filter(
          k=>positions.has(k)
        );
        if(!neighbors.length) continue;

        let x=0,y=0,total=0;
        for(const k of neighbors) {
          const p=positions.get(k);
          // Slightly favor stronger connected centers,
          // without letting the global hub dominate.
          const weight=k===hub
            ?1.25
            :degree.get(k)>degree.get(id)?1.15:1;
          x+=p.x*weight;
          y+=p.y*weight;
          total+=weight;
        }

        x/=total;
        y/=total;

        const origin=hubOrigins.get(id);
        const p=positions.get(id);

        // Most of the target comes from neighbor placement.
        // Keep a small branch anchor to reduce hub collapse.
        const tx=x*.90+origin.x*.10;
        const ty=y*.90+origin.y*.10;
        proposals.set(id,{
          x:p.x+(tx-p.x)*.35,
          y:p.y+(ty-p.y)*.35
        });
      }

      // Simultaneous updates avoid dependence on iteration order.
      for(const [id,next] of proposals) {
        Object.assign(positions.get(id),{
          x:next.x,y:next.y,vx:0,vy:0
        });
      }
    }
    // HOUSE_DM_REL_SHORT_LEAVES_V1
    // Place degree-one nodes near their only neighbor.
    // Keep an outward direction without forcing a distant outer ring.
    for(const id of ids) {
      if(id===hub||degree.get(id)!==1) continue;
      const neighbor=adjacency.get(id).values().next().value;
      const anchor=positions.get(neighbor);
      const p=positions.get(id);
      if(!anchor||!p) continue;

      const center=positions.get(hub);
      let dx=anchor.x-center.x,dy=anchor.y-center.y;
      if(Math.hypot(dx,dy)<1) {
        dx=p.x-anchor.x;
        dy=p.y-anchor.y;
      }
      if(Math.hypot(dx,dy)<1) {
        const angle=angles.get(id)||0;
        dx=Math.cos(angle);
        dy=Math.sin(angle);
      }

      // Small variation supports repeated layout attempts.
      const angle=Math.atan2(dy,dx)+(Math.random()-.5)*.65;
      const length=Math.max(
        150,(lengths.get(pairKey(id,neighbor))||220)-35
      );
      p.x=anchor.x+Math.cos(angle)*length;
      p.y=anchor.y+Math.sin(angle)*length;
      p.vx=0;
      p.vy=0;
    }
    // Final rectangle separation; prefer moving low-degree nodes.
    for(let pass=0;pass<45;pass++) {
      let changed=false;
      for(let i=0;i<ids.length;i++) {
        for(let j=i+1;j<ids.length;j++) {
          const ai=ids[i],bi=ids[j];
          const a=positions.get(ai),b=positions.get(bi);
          const dx=b.x-a.x,dy=b.y-a.y;
          const ox=(dims.get(ai).w+dims.get(bi).w)/2+
            65-Math.abs(dx);
          const oy=95-Math.abs(dy);
          if(ox<=0||oy<=0) continue;
          changed=true;
          const axis=ox<oy?'x':'y';
          const amount=(axis==='x'?ox:oy)+1;
          const sign=Math.sign(axis==='x'?dx:dy)||1;
          if(ai===hub) b[axis]+=sign*amount;
          else if(bi===hub) a[axis]-=sign*amount;
          else if(degree.get(ai)<degree.get(bi)) {
            a[axis]-=sign*amount;
          } else if(degree.get(bi)<degree.get(ai)) {
            b[axis]+=sign*amount;
          } else {
            a[axis]-=sign*amount/2;
            b[axis]+=sign*amount/2;
          }
        }
      }
      if(!changed) break;
    }

    let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
    for(const id of ids) {
      const p=positions.get(id),d=dims.get(id);
      minX=Math.min(minX,p.x-d.w/2);
      maxX=Math.max(maxX,p.x+d.w/2);
      minY=Math.min(minY,p.y-16);
      maxY=Math.max(maxY,p.y+16);
    }
    packed.push({
      ids,positions,minX,minY,w:maxX-minX,h:maxY-minY
    });
  }

  const area=packed.reduce((s,c)=>s+(c.w+220)*(c.h+220),0);
  const rowLimit=Math.max(1100,Math.sqrt(area)*1.3);
  let x=0,y=0,rowHeight=0;
  for(const c of packed) {
    if(x&&x+c.w>rowLimit) {
      x=0;y+=rowHeight+220;rowHeight=0;
    }
    for(const id of c.ids) {
      const p=c.positions.get(id);
      Object.assign(sim.get(id),{
        x:p.x-c.minX+x,y:p.y-c.minY+y,vx:0,vy:0
      });
    }
    x+=c.w+220;
    rowHeight=Math.max(rowHeight,c.h);
  }
}


// HOUSE_DM_REL_RANDOM_LAYOUT_V1
function relShuffleBranches(items) {
  const result=items.slice();
  for(let i=result.length-1;i>0;i--) {
    const j=Math.floor(Math.random()*(i+1));
    [result[i],result[j]]=[result[j],result[i]];
  }
  return result;
}

function relRandomLayoutScore(sim,nodes,links,context) {
  const { nodeDims } = context;
  const segments=[];
  const seen=new Set();
  for(const [a,b] of links) {
    if(a===b) continue;
    const key=JSON.stringify([a,b].sort());
    if(seen.has(key)) continue;
    seen.add(key);
    const p=sim.get(a),q=sim.get(b);
    if(p&&q) segments.push({a,b,p,q});
  }

  const orient=(a,b,c)=>
    (b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
  const intersects=(a,b,c,d)=>{
    const u=orient(a,b,c),v=orient(a,b,d);
    const s=orient(c,d,a),t=orient(c,d,b);
    return ((u>0&&v<0)||(u<0&&v>0))&&
      ((s>0&&t<0)||(s<0&&t>0));
  };

  let crossings=0;
  // Bound scoring work for unusually large graphs.
  const limit=60000;
  let checks=0;
  outer:
  for(let i=0;i<segments.length;i++) {
    const a=segments[i];
    for(let j=i+1;j<segments.length;j++) {
      if(++checks>limit) break outer;
      const b=segments[j];
      if(a.a===b.a||a.a===b.b||
        a.b===b.a||a.b===b.b) continue;
      if(intersects(a.p,a.q,b.p,b.q)) crossings++;
    }
  }

  let collisions=0,closePenalty=0;
  checks=0;
  outerNodes:
  for(let i=0;i<nodes.length;i++) {
    const a=sim.get(nodes[i].id);
    if(!a) return Infinity;
    const da=nodeDims.get(nodes[i].id)||{w:90,h:32};
    for(let j=i+1;j<nodes.length;j++) {
      if(++checks>limit) break outerNodes;
      const b=sim.get(nodes[j].id);
      if(!b) return Infinity;
      const db=nodeDims.get(nodes[j].id)||{w:90,h:32};
      const dx=Math.abs(a.x-b.x),dy=Math.abs(a.y-b.y);
      if(dx<(da.w+db.w)/2+12&&dy<44) collisions++;
      if(dx<(da.w+db.w)/2+45&&dy<80) closePenalty++;
    }
  }

  // Prioritize node separation, then fewer edge crossings.
  return collisions*100000+crossings*1000+closePenalty;
}

export function relChooseRandomLayout(sim,nodes,links,context) {
  let best=null,bestScore=Infinity;
  for(let attempt=0;attempt<3;attempt++) {
    const candidate=new Map(
      [...sim].map(([id,p])=>[id,{...p}])
    );
    galaxyLayout(candidate,nodes,links,context);
    if([...candidate.values()].some(p=>
      !Number.isFinite(p.x)||!Number.isFinite(p.y)
    )) continue;
    const score=relRandomLayoutScore(candidate,nodes,links,context);
    if(score<bestScore) {
      best=candidate;
      bestScore=score;
    }
  }
  if(best) {
    for(const [id,p] of best) Object.assign(sim.get(id),p);
  } else {
    // Let the existing validity check reject failed candidates.
    for(const p of sim.values()) p.x=NaN;
  }
}
