"""Blender 4.3: blender -b --factory-startup --python-exit-code 1 -P Helden.py
Build just two modules. Reuse Siedlung's skinned, clothed adult without rebuilding the village.
Coordinates: Z up, -Y forward, metres. All actions authored in armature rest space.
"""
from pathlib import Path
import sys
import bpy
from math import sin, cos, pi, tau
from mathutils import Vector as V, Euler, Quaternion
sys.path.insert(0,str(Path(__file__).resolve().parent))
import Siedlung as kit

HUMAN=dict(Idle=72, Walk=26, Run=18, Sprint=14, Jump=20, Dodge_Roll=20,
    Climb_Wall=27, Climb_Ledge_Vault=18, Crouch_Idle=56, Crouch_Sneak=36,
    Pickpocket_Reach=23, Combat_Idle=54, Sword_Slash_01=17, Sword_Slash_02=19,
    Parry_Block=15, Hit_Reaction=12, Death_Ragdoll=33, Brawl_Idle=42,
    Brawl_Punch_Left=13, Brawl_Punch_Right=14, Brawl_Kick=20, Grapple_Clinch=22,
    Grapple_Takedown=24, Knockout_Fall=27, Cast_Prep=23, Cast_Release=17,
    Slip_Stumble=22, Exhausted_Pant=32, Ride_Idle=48, Ride_Gallop=16)
HORSE=dict(Horse_Idle=65,Horse_Walk=32,Horse_Trot=21,Horse_Gallop=16,Horse_Jump=24)

def ease(x):
    x=max(0,min(1,x))
    return x*x*(3-2*x)

def human(name,u):
    t=tau*u
    pulse=sin(pi*u)**2
    strike=ease((u-.17)*3.3)-ease((u-.54)*2.3)
    end=ease((u-.1)*1.3)
    stagger=name=='Slip_Stumble'
    fall=name in ('Death_Ragdoll','Knockout_Fall')
    fight=name.startswith(('Combat','Sword','Parry','Brawl','Grapple'))
    climb=name.startswith('Climb')
    crawl=name.startswith('Crouch')
    mounted=name.startswith('Ride')
    pace={'Walk':.34,'Run':.65,'Sprint':.86,'Crouch_Sneak':.27}.get(name,0)
    rush=pace>.45
    twist=sin(t)*.04
    lean=.03+.019*sin(t)
    off=V((0,0,.005*sin(t)))
    rot={}
    if pace:
        lean+=pace*.32
        twist=sin(t)*pace*.29
        off.z+=abs(cos(t))*pace*.071
    if crawl:off.z-=.36;lean+=.55
    if fight:off.z-=.049;lean+=.11;twist-=.31
    if name.startswith('Sword'):
        twist+=(1 if name.endswith('01') else -1)*(.78*sin(t)-.39*strike)
    if name.startswith(('Brawl_Punch','Grapple')):twist+=strike*(.83 if name.endswith('Left') else -.51)
    if name=='Grapple_Takedown':lean+=.96*strike;off.z-=.23*strike
    if name=='Hit_Reaction':lean-=.58*pulse;twist+=.41*pulse
    if name=='Exhausted_Pant':lean=.49+.11*sin(t);off.z-=.068
    if name=='Pickpocket_Reach':lean+=.42*pulse;twist-=.38*pulse
    if name=='Jump':off.z-=.14*sin(t)**2 # world arc belongs to the controller
    if name=='Dodge_Roll':
        off.z-=.56*pulse
        rot['Pelvis']=(tau*ease(u),0,0)
        lean+=1.17*pulse
    if stagger:lean+=.9*pulse;off.z-=.4*pulse;twist+=.6*sin(t)
    if climb:lean=.24+.37*pulse if name.endswith('Vault') else .09
    if mounted:
        off.z=-.797+(.053 if name=='Ride_Gallop' else .008)*sin(t)
        lean=.29+.13*sin(t) if name=='Ride_Gallop' else .06
    if fall:
        off.z=-.784*end
        rot['Pelvis']=(-1.53*end,.16*end,.244*end)
        lean=.316*sin(pi*u)
    rot['Spine']=(lean,.04*sin(t),twist)
    rot['Head']=(-lean*.48,.035*cos(t),-.65*twist+.07*sin(t))
    for s,l in [(-1,'.L'),(1,'.R')]:
        drive=s*sin(t)
        thigh,knee,arm,elbow,wide,rear=.06,.107,.04,.16,.115,.04
        if pace:
            thigh+=pace*drive+(.24 if rush else .03)
            knee+=max(0,s*cos(t))*(1.13 if rush else .52)
            arm=-drive*pace-.17
            elbow=.97 if rush else .32
        if crawl:thigh+=1.05;knee+=1.63;arm-=.54;elbow=.96
        if fight:
            thigh+=.24+.23*s;knee+=.39;arm=.48-.24*s;elbow=1.09;wide=.32;rear=-.33
        if name.startswith('Brawl'):arm=.66;elbow=1.51
        if name.startswith('Brawl_Punch') and (s<0)==name.endswith('Left'):
            arm+=.77*strike;elbow-=1.42*strike;wide-=.28*strike
        if name=='Brawl_Kick' and s==1:thigh+=1.04*pulse;knee+=1.12*pulse-1.55*strike
        if name.startswith('Sword') and s>0:
            arm+=1.65*ease(4*u)-1.4*end;elbow-=.78*pulse;wide+=.58*pulse
            rear=(1 if name.endswith('01') else -1)*1.15*sin(t)
        if name=='Parry_Block':arm+=.83*pulse;wide+=.36*pulse;rear=-.75*pulse
        if name.startswith('Grapple'):arm=1.27+.18*drive;elbow=.33+.21*drive;wide=.32;rear=-.22
        if name=='Pickpocket_Reach' and s>0:arm+=.73*pulse;elbow+=.43*pulse
        if name=='Jump':thigh+=pulse*(.84+s*.38);knee+=1.15*pulse;arm+=2.2*pulse
        if name=='Dodge_Roll':thigh+=1.9*pulse;knee+=2.12*pulse;arm+=1.35*pulse;elbow+=1.5*pulse
        if climb:
            thigh=1.01+.73*drive;knee=1.3+.64*drive;arm=2.06-.77*drive;elbow=.58+.41*drive
            if name.endswith('Vault'):arm-=1.98*end;thigh*=1-end;knee*=1-end
        if stagger:arm+=1.19*pulse;wide+=1.07*pulse;thigh+=pulse*(.87+.34*s);knee+=1.07*pulse
        if fall:wide+=.85*end;arm+=.34*sin(pi*u);knee+=.61*sin(pi*u)
        if name=='Exhausted_Pant':arm=-.27;elbow=.54
        if mounted:thigh=1.07;knee=1.36;arm=.88;elbow=.42;rear=-.21
        if name.startswith('Cast'):
            phase=ease(u) if name=='Cast_Prep' else 1-end
            arm+=phase*2.08+(1.16*pulse if name=='Cast_Release' else 0)
            wide+=phase*.65;elbow+=phase*.65
        rot['Thigh'+l]=(-thigh,-s*(.53 if mounted else .057),0)
        rot['Shin'+l]=(knee,0,0)
        rot['Foot'+l]=((thigh-knee)*.72,0,0)
        rot['Arm'+l]=(-arm,-wide*s,rear*s)
        rot['Forearm'+l]=(-elbow,s*.036,-s*.13)
    return rot,off

def animate(rig,clips,pose,root):
    anim=rig.animation_data_create()
    for label,frames in clips.items():
        track=anim.nla_tracks.new()
        track.name=label
        track.mute=True
        act=bpy.data.actions.new(label)
        anim.action=act
        previous={}
        for k in range(frames+1):
            rot,offset=pose(label,k/frames)
            for name,b in rig.pose.bones.items():
                if name.startswith('Socket_'):continue
                q=b.bone.matrix_local.to_quaternion()
                r=q.inverted() @ Euler(rot.get(name,(0,0,0))).to_quaternion() @ q
                if name in previous and previous[name].dot(r)<0:r.negate()
                previous[name]=r
                b.rotation_mode='QUATERNION'
                b.rotation_quaternion=r
                b.keyframe_insert('rotation_quaternion',frame=1+k)
                if name==root:
                    b.location=q.inverted()@offset
                    b.keyframe_insert('location',frame=1+k)
        anim.action=None
        track.strips.new(label,1,act)
    for t in anim.nla_tracks:t.mute=False

def export(obj,rig,filename):
    bpy.ops.object.select_all(action='DESELECT')
    rig.select_set(True);obj.select_set(True)
    kit.sc.frame_set(1)
    bpy.ops.export_scene.gltf(filepath=str(kit.out/(filename+'.glb')),export_format='GLB',use_selection=True,
        export_apply=True,export_skins=True,export_animations=True,export_animation_mode='NLA_TRACKS',
        export_force_sampling=True,export_def_bones=False)

def gait(name,u):
    t=tau*u
    speed={'Horse_Idle':0,'Horse_Walk':.33,'Horse_Trot':.52,'Horse_Gallop':.73,'Horse_Jump':0}[name]
    leap=sin(pi*u)**2 if name.endswith('Jump') else 0
    rot={'Withers':(.036*speed*sin(t)+.23*leap,0,0),
         'Neck':(.043*sin(t)+.101*speed*cos(t)-.24*leap,0,.041*sin(t)),
         'Muzzle':(.057*cos(t)+.14*leap,0,.029*cos(t)),
         'Tail':(.15*sin(t)-speed*.54, .23*cos(t),.11*sin(t))}
    for j in range(4):
        phase=([0,.5,.75,.25] if speed<.4 else [0,.5,.5,0] if speed<.6 else [0,.13,.48,.65])[j]
        a=t+phase*tau
        fore=j<2
        flex=1 if fore else -1
        knee=flex*(speed*max(0,cos(a))*1.41+leap*(1.89 if fore else 1.16))
        swing=-sin(a)*speed-knee*.47
        rot['Upper'+str(j)]=(swing,0,0)
        rot['Lower'+str(j)]=(knee,0,0)
        rot['Hoof'+str(j)]=(-.6*(swing+knee),0,0)
    return rot,V((0,0,.006*sin(t)+.084*speed*abs(sin(t))))

def horse():
    bones={'Withers':(None,(0,.6,1.24),(0,-.55,1.34)),
        'Socket_Saddle':('Withers',(0,.04,1.605),(0,.04,1.72)),
        'Neck':('Withers',(0,-.57,1.37),(0,-1.03,1.92)),
        'Muzzle':('Neck',(0,-1.03,1.92),(0,-1.45,1.59)),
        'Tail':('Withers',(0,.93,1.39),(0,1.26,.57))}
    vs=[];fs=[];ids=[];groups={}
    def loft(bone,mat,rows,axis=2,n=14):
        # Elliptical sections along Z, or Y for barrel, muzzle and saddle.
        start=len(vs)
        for k,(x,y,z,rx,depth) in enumerate(rows):
            for i in range(n):
                a=tau*i/n
                groups.setdefault(bone,[]).append(len(vs))
                vs.append((x+rx*cos(a),y+(depth*sin(a) if axis==2 else 0),z+(depth*sin(a) if axis==1 else 0)))
                if k:
                    p=start+(k-1)*n+i;q=start+(k-1)*n+(i+1)%n
                    fs.append((p,q,q+n,p+n));ids.append(mat)
        fs.extend([tuple(reversed(range(start,start+n))),tuple(range(len(vs)-n,len(vs)))]);ids.extend([mat,mat])
    def oval(b,m,x,y,z,w,d,h):
        loft(b,m,[(x,y,z+h*sin(i*pi/8),w*cos(i*pi/8),d*cos(i*pi/8)) for i in range(-3,4)])
    def strap(b,pts,r=.017,m=1):
        for a,z in zip(pts,pts[1:]):
            w=V(z)-V(a)
            q=w.to_track_quat('Z','Y')
            start=len(vs)
            loft(b,m,[(0,0,t*w.length,r,r) for t in (-.03,.04,.96,1.03)],n=7)
            for i in range(start,len(vs)):vs[i]=V(a)+q@V(vs[i])
    loft('Withers',0,[(0,y,z,w,h) for y,z,w,h in [(-.98,1.17,.146,.19),(-.83,1.22,.31,.325),(-.59,1.24,.367,.41),(-.24,1.18,.34,.362),(.14,1.14,.383,.413),(.45,1.19,.367,.32),(.72,1.25,.394,.387),(.99,1.24,.267,.26),(1.04,1.22,.17,.158)]],1,22)
    loft('Neck',0,[(0,y,z,w,d) for y,z,w,d in [(-.68,1.14,.27,.25),(-.72,1.34,.31,.36),(-.8,1.53,.252,.34),(-.91,1.73,.19,.246),(-.99,1.94,.151,.22),(-1.04,2.073,.099,.149)]])
    loft('Muzzle',0,[(0,y,z,w,h) for y,z,w,h in [(-1.59,1.576,.084,.085),(-1.5,1.59,.131,.126),(-1.37,1.698,.11,.134),(-1.216,1.836,.158,.205),(-1.105,1.917,.171,.194),(-.962,1.944,.127,.123)]],1)
    for s in (-1,1):
        loft('Muzzle',0,[(s*.085,-1.07,2.006,.052,.064),(s*.104,-1.06,2.134,.05,.058),(s*.134,-1.074,2.235,.009,.017)])
        oval('Muzzle',2,s*.142,-1.238,1.911,.022,.037,.026)
        oval('Muzzle',2,s*.082,-1.555,1.62,.023,.023,.032)
        strap('Muzzle',[(s*.09,-1.048,2.066),(s*.169,-1.128,1.89),(s*.137,-1.43,1.594),(0,-1.51,1.747)])
        oval('Muzzle',4,s*.142,-1.425,1.599,.02,.039,.037)
        strap('Neck',[(s*.139,-1.425,1.6),(s*.249,-.997,1.49),(s*.238,-.43,1.74),(s*.1,-.28,1.819)],.009)
        for m,width in [(3,.363),(1,.315)]:
            oval('Withers',m,s*width,0,1.356,.034,.365 if m==3 else .266,.312 if m==3 else .25)
        for y in [-.31,.27]:strap('Withers',[(s*.19,y,1.55),(s*.354,y,1.33),(s*.316,y,.971),(0,y,.815)],.034)
    for j in range(4):
        fore=j<2
        y=-.655 if fore else .643
        x=.208 if j%2 else -.208
        bend=.012 if fore else .187
        end=y+.046
        up,lo,hoof=[a+str(j) for a in ('Upper','Lower','Hoof')]
        bones[up]=('Withers',(x,y,1.26),(x,y+bend,.57))
        bones[lo]=(up,(x,y+bend,.57),(x,end,.159))
        bones[hoof]=(lo,(x,end,.159),(x,end-.081,.03))
        loft(up,0,[(x,y+dy,z,r,r*d) for z,dy,r,d in [(.51,bend,.074,1.16),(.61,bend,.089,1),(.8,-.012,.094,1.28),(.94,-.039,.137,1.42),(1.17,0,.183,1.61),(1.36,0,.171,1.5),(1.52,0,.114,1.22)]])
        loft(lo,1,[(x,y+dy,z,r,r*1.14) for z,dy,r in [(.117,.012,.05),(.194,.041,.076),(.3,.04,.049),(.476,bend,.057),(.56,bend,.094),(.645,bend,.056)]])
        loft(hoof,2,[(x,end-.044,z,r,r*1.3) for z,r in [(.004,.086),(.018,.089),(.103,.078),(.165,.049)]])
    for i in range(14):
        v=i/13
        y=-.836+.53*v;z=2.085-.53*v
        loft('Neck',2,[(-.162,y,z-.32,.009,.015),(-.133,y,z-.16,.053,.074),(-.04,y,z,.073,.064),(0,y,z+.03,.031,.047)])
    for i in range(9):
        x=.065*cos(i*2.4)
        loft('Tail',2,[(x,1.23+.065*sin(i),.33+.13*sin(i),.015,.026),(x,1.21,.69,.059,.04),(x,1.175,1.13,.061,.084),(x,.896,1.429,.04,.09)])
    loft('Withers',1,[(0,y,z,w,h) for y,z,w,h in [(-.39,1.625,.205,.07),(-.295,1.64,.257,.106),(-.151,1.568,.29,.061),(.13,1.55,.272,.063),(.281,1.642,.28,.112),(.354,1.62,.23,.074)]],1)
    mesh=bpy.data.meshes.new('SK_Mount')
    mesh.from_pydata(vs,[],fs)
    for p,m in zip(mesh.polygons,ids):p.material_index=m;p.use_smooth=True
    for label,c in [('Kastanie',(.258,.071,.032)),('Leder',(.071,.027,.014)),('Mähne',(.017,.01,.009)),('Wolle',(.07,.174,.165)),('Messing',(.59,.357,.08))]:
        mesh.materials.append(kit.costume(label,c,.66 if label=='Messing' else 0))
    bm=kit.bmesh.new();bm.from_mesh(mesh)
    kit.bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(mesh);bm.free()
    obj=bpy.data.objects.new(mesh.name,mesh)
    sc=kit.sc;sc.collection.objects.link(obj)
    arm=bpy.data.armatures.new('Rig_Horse')
    rig=bpy.data.objects.new(arm.name,arm);sc.collection.objects.link(rig)
    bpy.context.view_layer.objects.active=rig;rig.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    for name,(parent,a,b) in bones.items():
        bone=arm.edit_bones.new(name);bone.head=a;bone.tail=b
        if parent:bone.parent=arm.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    for key,idx in groups.items():obj.vertex_groups.new(name=key).add(idx,1,'REPLACE')
    sub=obj.modifiers.new('Muscles','SUBSURF');sub.levels=sub.render_levels=1
    dis=obj.modifiers.new('Coat','DISPLACE');dis.texture=bpy.data.textures.new('Fell','CLOUDS')
    dis.texture.noise_scale=.038;dis.strength=.003
    skin=obj.modifiers.new('Skin','ARMATURE');skin.object=rig;obj.parent=rig
    animate(rig,HORSE,gait,'Withers')
    export(obj,rig,'Mount_Horse')

if __name__=='__main__':
    kit.character(False,sys.modules[__name__])
    horse()
