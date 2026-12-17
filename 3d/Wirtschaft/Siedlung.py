"""Blender 4.x | blender -b --factory-startup --python-exit-code 1 -P Siedlung.py
Units are metres. Run from the project root. Geometry and material slots only.
"""
import bpy
import bmesh
import math
import random
from mathutils import Vector
from pathlib import Path
from math import sin, cos, pi, tau

root = Path.cwd()
out = root / "assets" / "modules"
out.mkdir(parents=True,exist_ok=True)
rng = random.Random(127)
rand = rng.uniform
V = Vector
X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1.0

def material(name, tint, rough, metal=0, graded=False, light=None):
    m = bpy.data.materials.new("M_" + name)
    m.use_nodes = True
    m.use_backface_culling = name not in ("Leaf","Tapestry","Flame","Glass","Ramp")
    nodes, links = m.node_tree.nodes, m.node_tree.links
    bs = nodes.get("Principled BSDF")
    bs.inputs['Base Color'].default_value = (*tint, 1)
    bs.inputs['Roughness'].default_value = rough
    bs.inputs['Metallic'].default_value = metal
    if light:
        bs.inputs['Emission Color'].default_value = (*light, 1)
        bs.inputs['Emission Strength'].default_value = 2.8
    if graded:
        m['vertexTint']=tint
        bs.inputs['Base Color'].default_value=(1,1,1,1)
    return m


oak=material("Wood_Aged",(.38,.178,.076),.72,graded=True)
dark=material("Wood_Dark",(.175,.07,.029),.68,graded=True)
cut=material("Wood_Cut",(.557,.274,.097),.6,graded=True)
stone=material("Stone_Rough",(.49,.439,.36),.84,graded=True)
plaster=material("Lime",(.84,.72,.56),.93,graded=True)
slate=material("Roof_Shingle",(.266,.121,.049),.7,graded=True)
mortar=material('Mortar',(.083,.068,.061),.92)
iron=material('Iron_Forged',(.094,.082,.075),.49,.68)
brass=material('Brass',(.72,.37,.097),.31,.78)
copper=material('Copper',(.66,.254,.102),.38,.69)
leather=material('Hide',(.32,.105,.032),.7)
wool=material("Cloth_Tapestry",(.65,.066,.049),.85,graded=True)
teal=material("Damask",(.047,.285,.275),.77,graded=True)
linen=material("Linen",(.93,.75,.49),.86,graded=True)
gold=material("Embroidery",(.86,.518,.163),.48,.21)
wax=material("Wax",(.89,.687,.405),.54)
flame=material("Flame",(1,.63,.084),.38,light=(1,.39,.066))
glass=material("Glass",(.23,.64,.59),.095,.34)
glass.node_tree.nodes.get('Principled BSDF').inputs['Alpha'].default_value=.31
if hasattr(glass,'blend_method'):glass.blend_method='BLEND'
water=material("Elixir",(.019,.46,.32),.15,.12,light=(.006,.27,.15))
window=material("Window",(.28,.62,.86),.25,.04,light=(.35,.72,1.0))
leaf=material("Leaf",(.115,.227,.072),.85)
vellum=material("Vellum",(.76,.535,.271),.81)
seal=material("Crimson",(.52,.026,.015),.36)
ramp=material("Ramp",(.25,.55,.41),1)
# Local +Y is north, exported as -Z. Architectural origins are always (0,0,0).
part = "Module"
batches = {}
pivots={"Lid":V((0,.24,.374))}
def add(points, polys, mat, bevel, density=1.5, grain=None):
    verts, faces, coords, colours = batches.setdefault((part, mat, 0 if bevel==0 else .002 if bevel <=.004 else .007 if bevel <.014 else .016), ([], [], [], []))
    points = [V(p) - pivots.get(part,V((0,0,0))) for p in points]
    first = len(verts)
    verts.extend(points)
    shade = rand(.41,1.26) if mat==stone else rand(.62,1.19) if mat in (stone, oak, dark, cut, plaster, slate) else 1
    tint = mat.get("vertexTint", (1,1,1))
    colours.extend([tuple(shade*c for c in tint)+(1,)] * len(points))
    du, dv = rand(0, 1), rand(0, 1)
    for face in polys:
        faces.append(tuple(first + j for j in face))
        p, q, r = (points[i] for i in face[:3])
        n = (q - p).cross(r - p).normalized()
        u = V(grain) if grain is not None else q - p
        u -= n * n.dot(u)
        u = u.normalized() if u.length > .0001 else (q - p).normalized()
        v = n.cross(u)
        coords.extend((points[i].dot(u)/density+du, points[i].dot(v)/density+dv) for i in face)

def prism(low, high, mat, bevel, grain=None):
    n = len(low)
    faces = [tuple(reversed(range(n))), tuple(range(n, 2*n))]
    faces += [(i, (i+1)%n, (i+1)%n+n, i+n) for i in range(n)]
    add(low + high, faces, mat, bevel, grain=grain)

def frame(p, q):
    a, b = V(p), V(q)
    d = (b-a).normalized()
    x = d.cross(Z if abs(d.z) < .99 else Y).normalized()
    return a, b, d, x, d.cross(x)

def hewn(p,q,w,h,mat,bevel):
    a,b,d,x,y=frame(p,q)
    length=(b-a).length
    # Slice a tapered, bowed scantling at irregular intervals. End mitres meet the grid.
    n=4 if length>1.3 else 2 if length>.52 else 1
    vs=[]; fs=[]
    section=[(-.8,-1),(.8,-1),(1,-.79),(1,.81),(.78,1),(-.78,1),(-1,.8),(-1,-.8)]
    bow=rand(-1,1)*min(.013,h*.08)
    for k in range(n+1):
        t=k/n
        origin=a.lerp(b,t)+y*bow*sin(pi*t)
        for u,v in section:
            vs.append(origin+x*(u*w*.5*rand(.979,1.012))+y*(v*h*.5*rand(.98,1.012)))
        if k:
            for j in range(8):
                r=(k-1)*8+j; s=(k-1)*8+(j+1)%8
                fs.append((r,s,s+8,r+8))
    fs.extend([tuple(reversed(range(8))),tuple(range(n*8,n*8+8))])
    add(vs,fs,mat,min(bevel,min(w,h)*.07),grain=d)

def beam(p,q,w,h,mat=oak,bevel=.009):
    hewn(p,q,w,h,mat,bevel)

def boulder(x,y,z,w,d,h):
    # Four broken elliptical rings per fieldstone, with an individual course angle.
    a=rand(-.045,.045)
    vs=[]; fs=[]
    for j,(lift,r) in enumerate([(-.51,.79),(-.36,1),(.32,1),(.52,.81)]):
        for i in range(8):
            t=(i+.5)*tau/8
            px=math.copysign(abs(cos(t))**.45,cos(t))*w*r*rand(.486,.547)
            py=math.copysign(abs(sin(t))**.44,sin(t))*d*r*rand(.485,.57)
            pz=(lift+rand(-.042,.042))*h
            vs.append(V((x+px*cos(a)-pz*sin(a),y+py,z+pz*cos(a)+px*sin(a))))
            if j:
                f=(j-1)*8+i;g=(j-1)*8+(i+1)%8
                fs.append((f,g,g+8,f+8))
    fs.extend([tuple(reversed(range(8))),tuple(range(24,32))])
    add(vs,fs,stone,0,density=1.05)

def fissures(a,b,c,d):
    if b-a<.08 or d-c<.08:return
    count=max(1,round((d-c)/.173))
    step=(d-c)/count
    for j in range(count):
        k=max(1,round((b-a)/rand(.224,.348)))
        boundaries=[a]+[a+(i+rand(-.22,.22))*(b-a)/k for i in range(1,k)]+[b]
        for x0,x1 in zip(boundaries,boundaries[1:]):
            boulder((x0+x1)/2,0,c+(j+.5)*step,(x1-x0)*1.025,rand(.244,.306),step*1.022)

def box(x,y,z,w,d,h,mat=oak,b=.007):
    if mat==stone:return boulder(x,y,z,w,d,h)
    axis=max(range(3),key=lambda j:(w,d,h)[j])
    half=(X*w,Y*d,Z*h)[axis]*.5
    a=V((x,y,z))
    u,v=((d,h),(w,h),(w,d))[axis]
    if mat in (window,linen) and min(w,d,h)>.026:
        # Keep thin plaster/cloth layers full at the edges.
        vs=[V((x+i*w/2,y+j*d/2,z-h/2)) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]]
        return prism(vs,[v+Z*h for v in vs],mat,b,(X,Y,Z)[axis])
    hewn(a-half,a+half,u,v,mat,b)

def cask():
    radii=[(0,.29),(.043,.312),(.154,.343),(.411,.37),(.646,.346),(.812,.31),(.858,.292)]
    for i in range(16):
        t=i*tau/16
        points=[]
        for z,r in radii:
            for a in (t+.005,t+tau/16-.005):
                points.append(V(((r+rand(-.003,.003))*cos(a),r*sin(a),z)))
        add(points,[(j,j+1,j+3,j+2) for j in range(0,len(points)-2,2)],oak if i%3 else cut,0,grain=Z)
    for h,r in [(.063,.322),(.269,.364),(.572,.363),(.78,.32)]:
        post(0,0,h,r,.043,iron,20,.003)
    for i in range(7):
        x=(i-3)*.082
        box(x,0,.849,.079,2*math.sqrt(.293**2-x*x),.027,oak,.004)
    post(.075,-.108,.861,.031,.023,dark,12)

def stack():
    for k in range(11):
        z=.118+k*.202
        for sign in (-1,1):
            boulder(sign*.186,-.246,z,.357,.21,.201)
            boulder(sign*.186,.246,z,.357,.21,.201)
            boulder(.271*sign,0,z,.208,.323,.202)
    for k in (0,1):
        for s in (-1,1):
            boulder(.34*s,0,2.308+.194*k,.255,.764,.197)
            boulder(0,.298*s,2.308+.194*k,.46,.188,.197)
    post(0,0,2.18,.25,.03,iron)

def eave():
    for i in range(9):
        x=i*2/9
        lip=rand(-.52,-.462)
        low=[V((x+a,y,y*.625+.025+rand(-.004,.004))) for a,y in [(0,lip+.022),(.041,lip),(.202,lip),(.219,lip+.047),(.219,.059),(0,.059)]]
        prism(low,[p+Z*.056 for p in low],slate,.003)
    beam((0,-.409,-.277),(2,-.409,-.277),.114,.133,dark)
    for x in (.287,1.29):
        beam((x,-.531,-.392),(x,0,-.05),.102,.115,oak)
        beam((x,-.144,-.738),(x,-.414,-.314),.089,.094,cut)
        post(x,-.414,-.48,.062,.157,dark,10)
        post(x,-.414,-.482,.058,.026,brass)

def shutter():
    for i in range(5):box((i-2)*.108,0,.775,.106,.066,1.524,teal if i%2 else dark,.006)
    for z in (.248,1.266):
        box(0,-.065,z,.531,.052,.086,oak)
        for x in (-.194,.194):nail(x,-.101,z)
    beam((-.211,-.066,.294),(.214,-.066,1.22),.056,.08,cut)
    rosette(0,-.063,1.408,.087,brass)

def sconce():
    beam((0,0,.16),(0,-.38,.472),.075,.068,iron)
    beam((0,0,.503),(0,-.38,.503),.064,.061,iron)
    post(0,-.35,.157,.045,.533,dark,10)
    turned(0,-.35,.593,[(0,.045),(.119,.092),(.185,.103),(.205,.125)],iron)
    for k in range(5):turned(.046*cos(k*2),-.35+.045*sin(k*2),.762,[(0,.032),(.068,.058),(.127,.036),(.181+.06*sin(k),.004)],flame,8)

def chair():
    for s in (-1,1):
        for t in (-1,1):
            x=s*.197;y=t*.194
            turned(x,y,0,[(0,.032),(.043,.043),(.073,.029),(.21,.024),(.30,.043),(.352,.032),(.442,.044)],dark,10)
            post(x,y,.294,.044,.019,brass)
        beam((s*.197,-.22,.21),(s*.197,.22,.21),.056,.046)
        beam((s*.197,.194,.39),(s*.197,.259,1.036),.063,.059)
        turned(s*.197,.26,1.02,[(0,.025),(.04,.05),(.086,.004)],cut,10)
        beam((-.21,s*.194,.133),(.21,s*.194,.133),.046,.043)
    for j in range(4):box(0,-.183+j*.122,.431,.505,.12,.058,cut)
    for j in range(3):box(0,.224+j*.013,.672+j*.135,.397,.048,.095,oak)
    for x in (-.165,.165):nail(x,.227,.94)
    rosette(0,.219,.94,.045)

def cot():
    for s in (-1,1):
        for t in (-1,1):
            x=.404*s;y=.78*t
            turned(x,y,0,[(0,.055),(.045,.063),(.134,.049),(.55,.049),(.586,.06),(.62,.042),(.67,.062),(.74,.002)],oak,12)
        for h in (.24,.342):box(s*.407,0,h,.072,1.564,.092,oak)
        for k in range(5):box((k-2)*.148,.785*s,.417,.14,.064,.304 if s<0 else .498,cut)
        beam((-.415,.78*s,.563),(.415,.78*s,.563),.097,.057,dark)
    box(0,0,.346,.75,1.49,.22,linen,.016)
    box(0,.53,.487,.55,.311,.096,linen,.016)
    for i in range(18):
        x=(i/17-.5)*.823
        for j in range(9):
            def v(a,b):
                return V((a,b,.491+.016*sin(a*37+b*4)-max(0,abs(a)-.365)*2.1))
            p=.349-.117*j
            add([v(x-.025,p),v(x-.025,p-.122),v(x+.025,p-.122),v(x+.025,p)],[(0,1,2,3)],gold if j in (1,7) else teal,0)

def knot(x,y,z,length):
    for k in range(3):
        vs=[]
        for i in range(13):
            r=length*(1+.29*k)*rand(.89,1.06)
            vs.append(V((x+cos(i*tau/13)*r,y+sin(i*tau/13)*r*.345,z-k*.00045)))
        if not k:add(vs,[tuple(range(13))],dark,0)
        else:
            for a,b in zip(vs,vs[1:]):cylinder(a,b,.0016,dark,4,0)

def cylinder(p, q, r, mat, n=20, bevel=.003, end=None):
    a,b,d,x,y = frame(p,q)
    vs = [x*cos(i*tau/n) + y*sin(i*tau/n) for i in range(n)]
    prism([a+v*r for v in vs], [b+v*(r if end is None else end) for v in vs], mat, bevel, d)

def assemble(asset):
    objects = []
    for index, ((piece,mat,bev),(verts,faces,coords,rgb)) in enumerate(batches.items(), 1):
        name = f"SM_{asset}_{piece}_{mat.name[2:]}_{index:02}"
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(verts,[],faces)
        mesh.materials.append(mat)
        mesh.update()
        uv = mesh.uv_layers.new(name='UVMap')
        for loop,co in zip(uv.data,coords):
            loop.uv = co
        tint = mesh.color_attributes.new(name="Tint",type='BYTE_COLOR',domain='POINT')
        for pt,value in zip(tint.data,rgb):
            pt.color = value
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        bm.to_mesh(mesh)
        bm.free()
        for f in mesh.polygons:
            f.use_smooth = True
        obj = bpy.data.objects.new(name,mesh)
        scene.collection.objects.link(obj)
        obj.location = pivots.get(piece,V((0,0,0)))
        if bev:
            bevel = obj.modifiers.new("Edge radius",'BEVEL')
            bevel.width, bevel.segments, bevel.limit_method = bev, 2, 'ANGLE'
            bevel.angle_limit = math.radians(33)
            bevel.harden_normals = True
        if mat in (stone,slate,plaster,mortar,oak,cut,dark,linen) and piece!='Lid':
            sub=obj.modifiers.new('Organic surface','SUBSURF')
            sub.levels=sub.render_levels=1
            if mat!=stone:sub.subdivision_type='SIMPLE'
            texture=bpy.data.textures.new('Weather_'+name,type='VORONOI' if mat==stone else 'CLOUDS')
            texture.noise_scale=.136 if mat==stone else .338
            mod=obj.modifiers.new('Time and rain','DISPLACE')
            mod.texture=texture
            mod.strength=.024 if mat==stone else .014 if mat==slate else .007 if mat==plaster else .003
            # Retain silhouette detail, collapse near-coplanar subdivisions before export.
            dec=obj.modifiers.new('Browser budget','DECIMATE')
            dec.ratio=.22 if mat in (stone,slate) else .145
            dec.use_collapse_triangulate=True
        normal = obj.modifiers.new("Area normals",'WEIGHTED_NORMAL')
        normal.keep_sharp = True
        objects.append(obj)
    batches.clear()
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.transform_apply(location=False,rotation=True,scale=True)
    return objects

options = dict(export_format='GLB',  use_selection=True, export_apply=True,
               export_texcoords=True, export_normals=True, export_yup=True,
               export_materials='EXPORT', export_draco_mesh_compression_enable=False)
if bpy.app.version >= (4,2,0):
    options.update(export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True)

def post(x,y,z,r,h,m=iron,n=12,b=.002,end=None):
    cylinder((x,y,z),(x,y,z+h),r,m,n,b,end)

def nail(x,y,z,r=.018,m=brass):
    cylinder((x,y+.01,z),(x,y-.012,z),r,m,8,.002,r*.77)

def hoop(x,y,z,r,s,m=brass,n=16):
    for i in range(n):
        def at(k):return (x+r*cos(k*tau/n),y,z+r*sin(k*tau/n))
        cylinder(at(i),at(i+1),s,m,6,0)

def rosette(x,y,z,r,mat=gold):
    hoop(x,y,z,r,r*.034,mat,24)
    for i in range(8):
        a=i*pi/4
        def v(rad,offset=0):return V((x+rad*cos(a+offset),y,z+rad*sin(a+offset)))
        vs=[v(r*.125,-.42),v((.945 if i%2==0 else .695)*r),v(r*.125,.42)]
        prism(vs,[p-Y*.004 for p in vs],mat,0)
    nail(x,y-.01,z,r*.103,mat)

def turned(x,y,z,profile,m,n=16):
    vs=[(x+r*cos(tau*j/n),y+r*sin(tau*j/n),z+h) for h,r in profile for j in range(n)]
    faces=[tuple(range(n-1,-1,-1)),tuple(range(len(vs)-n,len(vs)))]
    for i in range(len(profile)-1):
        for j in range(n):
            a=i*n+j;b=i*n+(j+1)%n
            faces.append((a,b,b+n,a+n))
    add(vs,faces,m,0)

def candle(x,y,z,height=.19,r=.034):
    post(x,y,z,.063,.024,brass)
    post(x,y,z+.016,r,height,wax)
    for i in range(3):
        a=i*2.35
        post(x+r*cos(a),y+r*sin(a),z+height-.055,.006,.071,wax,6,0)
    post(x,y,z+height+.01,.004,.03,iron,6,0)
    turned(x,y,z+height+.032,[(0,.006),(.019,.019),(.04,.014),(.079,.001)],flame,9)

def wall(kind,opening=''):
    # Wall bay 2 by 3.2 m. All panels share the same centreline.
    has_window=opening=='Window'
    door=opening in ('Door','Portal')
    lo,hi=(.435,1.565) if has_window else (.30,1.70)
    sill,head=(.895,2.52) if has_window else (0,2.385)
    def fill(a,b,z0,z1):
        # Sew both faces of each infill together before normal recalculation.
        # Disconnected, open sheets could turn away and disappear from the street.
        nx=max(2,round((b-a)*5));nz=max(2,round((z1-z0)*4))
        stride=nx+1
        span=stride*(nz+1)
        surf=[];polys=[]
        for sign in (-1,1):
            offset=len(surf)
            for j in range(nz+1):
                for i in range(nx+1):
                    surf.append(V((a+(b-a)*i/nx,sign*(.095 if kind=='Stone' else .077)+rand(-.004,.004),z0+(z1-z0)*j/nz)))
                    if i<nx and j<nz:
                        k=offset+j*stride+i
                        face=(k,k+1,k+stride+1,k+stride)
                        polys.append(face if sign==-1 else face[::-1])
        edge=([i for i in range(nx)]+[j*stride+nx for j in range(nz)]
              +[nz*stride+i for i in range(nx,0,-1)]+[j*stride for j in range(nz,0,-1)])
        for k,r in zip(edge,edge[1:]+edge[:1]):
            polys.append((r,k,k+span,r+span))
        add(surf,polys,mortar if kind=='Stone' else plaster,0,grain=X)
    if opening:
        fill(0,lo,0,3.2);fill(hi,2,0,3.2)
        fill(lo,hi,head,3.2)
        if has_window:fill(lo,hi,0,sill)
    else:fill(0,2,0,3.2)
    if kind=='Stone':
        if opening:
            fissures(0,lo,0,2.95);fissures(hi,2,0,2.95)
            fissures(lo,hi,head,2.95)
            if has_window:fissures(lo,hi,0,sill)
        else:fissures(0,2,0,2.95)
    else:
        if door:
            # One flush tread. The sill beam stops at the two jambs.
            for x in (.156,1.844):box(x,0,.115,.312,.208,.186,dark)
            box(1,-.027,-.022,1.38,.404,.061,cut,.004)
        else:box(1,0,.115,2,.208,.186,dark)
        if not opening:
            box(1,0,1.55,.123,.208,3.1,oak)
            for s in (-1,1):
                beam((1+s*.93,0,.16),(1+s*.055,0,1.63),.19,.132,oak)
                beam((1+s*.95,0,2.985),(1+s*.097,0,2.12),.19,.128,oak)
            box(1,0,1.748,2,.22,.115,dark)
    for x in (.064,1.936):
        box(x,0,1.6,.128,.241,3.2,dark)
        for z in (.24,2.75,2.95):nail(x,-.126,z)
    box(1,0,3.048,2,.241,.29,dark)
    box(1,0,2.876,2,.258,.053,cut)
    if opening:
        for x in (lo,hi):
            box(x,0,(head+sill)/2,.115,.254,head-sill,oak)
            box(x,0,(head+sill)/2,.052,.281,head-sill,cut)
            for z in (sill+.177,head-.138):nail(x,-.149,z)
        box(1,0,head,hi-lo+.268,.269,.154,oak)
        box(1,0,head+.088,hi-lo+.327,.30,.045,cut)
    if door:
        for i in range(10):box(.375+i*.139,0,2.185,.14,.088,.334,oak,.004)
        box(1,0,2.048,1.435,.193,.068,dark)
        for x,s in [(.29,1),(1.71,-1)]:
            beam((x,0,2.016),(x+s*.324,0,2.347),.243,.125,oak)
            box(x-s*.033,0,.151,.181,.314,.304,stone,.016)
        if opening=='Door':
            # Cover the expansion gap on the street side. Swing is towards +Y.
            for x in (.355,1.645):
                box(x,-.113,1.01,.087,.038,2.025,dark,.003)
            box(1,-.113,2.012,1.364,.038,.08,dark,.003)
        if opening=='Portal':
            for j in range(9):box(.426+j*.144,0,1.166,.141,.088,2.332,oak)
            for z in (.32,1.93):
                box(1,0,z,1.32,.132,.093,iron)
                for i in range(7):nail(.43+i*.186,-.075,z)
            rosette(1,-.068,1.49,.247,brass)
            nail(.568,-.112,1.06,.058,brass)
            hoop(.568,-.14,.974,.09,.014,brass)
    if has_window:
        box(1,0,sill,1.43,.422,.122,cut)
        box(1,0,1.70,1.06,.024,1.53,window)
        for f in (-1,1):
            box(1,.044*f,1.71,.072,.113,1.55,oak)
            box(1,.044*f,1.92,1.063,.113,.087,oak)
            # Leaded diamond lattice clipped at the reveals.
            for slope in (-1.38,1.38):
                for k in range(-7,8):
                    intercept=1.70+k*.371
                    xs=sorted(((.952-intercept)/slope,(2.43-intercept)/slope))
                    a,b=max(-.516,xs[0]),min(.516,xs[1])
                    if b-a>.02:beam((a+1,.028*f,intercept+a*slope),(b+1,.028*f,intercept+b*slope),.016,.016,iron,0)
    if not opening:
        for t in (0,2):
            beam((t,0,2.463),(t+(.447 if t==0 else -.447),0,2.92),.267,.154,dark)

def floor():
    for k in range(10):
        y=k*.2+.10
        box(1,y,-.047,2,.194,.094,oak if k%4 else cut,.003)
        if k in (0,3,7):knot(rand(.21,1.77),y+rand(-.03,.03),.003,rand(.018,.038))
        for x in (.058,1.942):post(x,y,-.005,.011,.006,iron,7,0)
    box(1,1,-.112,2,2,.039,dark,0)
    for y in (.1,1.05):
        box(1,y,-.186,2,.148,.175,dark)
        box(1,y,-.262,2,.171,.036,cut)
    box(.082,1,-.275,.164,2,.19,dark)

def rail(p,q,h=.9):
    a,b=V(p),V(q)
    for i in range(9):
        j=a.lerp(b,i/8)
        r=.103 if i in (0,8) else .043
        beam(j,j+Z*h,r,r,oak)
        if i in (0,8):
            beam(j+Z*h,j+Z*(h+.076),.123,.123,cut)
            beam(j+Z*.752,j+Z*.79,.114,.114,brass,.003)
    beam(a+Z*h,b+Z*h,.103,.086,cut)
    beam(a+Z*.156,b+Z*.156,.05,.058,dark)

def stairs():
    global part
    for i in range(18):
        d,h=4/18,3.2/18
        box(1,(i+.5)*d,(i+1)*h-.031,1.78,d+.028,.062,cut)
        box(1,i*d+.025,(i+.5)*h,1.765,.052,h,oak)
        for x in (.287,1.713):post(x,i*d+.054,(i+1)*h-.004,.014,.006,iron,8,0)
    for x in (.177,1.823):
        beam((x,.074,-.068),(x,4,3.073),.138,.216,dark)
        rail((x,0,0),(x,2,1.6));rail((x,2,1.6),(x,4,3.2))
    part='Collision'
    add([(.115,0,0),(1.885,0,0),(1.885,4,3.2),(.115,4,3.2)],[(0,1,2,3)],ramp,0)
    part='Module'

def roof():
    for i in range(8):
        y=i*.25
        for j in range(9 if i%2 else 8):
            x=max(0,(j-.5*(i%2))*.25)
            w=(.125 if i%2 and j in (0,8) else .25)-.003
            length=min(.365,2-y)
            pts=[]
            lip=rand(.004,.033)
            for u,v in [(0,.14),(.09,0),(.88,.009),(1,.11),(1,1),(0,1)]:
                t=y+length*v
                pts.append(V((x+w*u,t-lip*(1-v),t*.625+.079-.057*v+rand(-.003,.003))))
            prism(pts,[v+Z*.038 for v in pts],slate,.003)
    for x in (.1,1.9):beam((x,0,0),(x,2,1.25),.15,.173,dark)
    for i in range(5):
        y=i*.4
        low=[V((x,t,t*.625-.019)) for x,t in ((0,y),(2,y),(2,y+.406),(0,y+.406))]
        prism(low,[p+Z*.045 for p in low],dark,0)

def banner():
    # A scalloped woven hanging with bronze trim and an embroidered solar crest.
    cylinder((-.755,0,1.94),(.755,0,1.94),.034,brass)
    for i in range(22):
        def point(j,t):
            x=(j/22-.5)*1.23
            return V((x,.025*sin(j*.91),1.92-t*(1.59+.274*(1-abs(x)*1.62))))
        pts=[point(i,0),point(i+1,0),point(i+1,1),point(i,1)]
        prism(pts,[v+Y*.018 for v in pts],wool if i not in (1,20) else gold,0)
        if i%2==0:
            box(point(i,.1).x,0,1.935,.063,.044,.108,leather)
            post(point(i,1).x,0,point(i,1).z-.072,.014,.076,gold,6,0)
    rosette(0,-.045,1.165,.403)
    for x in (-.33,.33):
        rosette(x,-.044,.582,.088)
        rosette(x,-.044,1.685,.088)
    for z in (.717,1.653):
        box(0,-.05,z,.339,.014,.014,gold,0)
    for i in range(4):box(0,-.046,.335+i*.083,.018,.012,.018,gold,0)

def carpet():
    box(0,0,.008,2.86,2.08,.015,wool,.002)
    box(0,0,.017,2.57,1.793,.006,teal,0)
    for s in (-1,1):
        for k in range(2):
            box(0,s*(.959-.101*k),.023,2.712-k*.24,.022,.005,gold,0)
            box(s*(1.36-.126*k),0,.023,.022,1.94-.19*k,.005,gold,0)
        for i in range(48):
            box(s*1.461,-1.005+i*.043,.008,rand(.062,.127),.016,.014,linen,0)
    for i in range(-4,5):
        for j in range(-2,3):
            x=i*.268;y=j*.308
            q=[V((x+dx,y+dy,.023)) for dx,dy in ((-.111,0),(0,-.13),(.111,0),(0,.13))]
            prism(q,[v+Z*.002 for v in q],gold if (i+j)%2 else wool,0)

def table():
    for s in (-1,1):
        for t in (-1,1):
            x=s*.975;y=t*.359
            turned(x,y,0,[(0,.098),(.084,.092),(.123,.07),(.524,.057),(.595,.097),(.683,.076),(.816,.089)],dark,10)
            post(x,y,.129,.072,.032,brass)
        box(s*.975,0,.224,.103,.864,.119,cut)
        box(0,s*.394,.714,2.18,.096,.183,oak)
        box(0,s*.45,.67,2.125,.03,.044,cut)
        for k in range(7):nail(k*.332-.994,s*.458,.738,.015)
    box(0,0,.215,2.168,.112,.128,dark)
    for k in range(5):box(0,(k-2)*.207,.851,2.352,.204,.097,cut if k%3 else oak)
    for s in (-1,1):box(1.193*s,0,.851,.079,1.032,.097,dark)

def stool():
    post(0,0,.447,.232,.063,cut,18)
    for j in range(3):
        a=j*tau/3
        beam((.226*cos(a),.226*sin(a),0),(.132*cos(a),.132*sin(a),.46),.065,.065,dark)

def book(x,y,z,w,h,m):
    box(x,y,z+h/2,w,.206,h,m,.003)
    for i in (.055,h-.046):box(x,y-.105,z+i,w,.015,.013,gold,0)
    if w>.076:box(x,y-.106,z+h*.63,w*.576,.015,.052,vellum,0)

def bottle(x,y,z,s,m,elixir=False):
    prof=[(0,.086),(.025,.107),(.109,.139),(.201,.111),(.248,.055),(.313,.046),(.322,.061),(.349,.061)]
    turned(x,y,z,[(h*s,r*s) for h,r in prof],m,18 if elixir else 10)
    if elixir:
        turned(x,y,z,[(h*s,r*s) for h,r in [(.008,.075),(.029,.098),(.109,.129),(.179,.112),(.185,.116)]],water,18)
        for h,r in ((.046,.121),(.276,.052),(.324,.068)):post(x,y,z+h*s,r*s,.019*s,brass,18)
        nail(x,y-.137*s,z+.118*s,.042*s,brass)
        nail(x,y-.15*s,z+.118*s,.025*s,teal)
    post(x,y,z+.347*s,.042*s,.048*s,leather,10)

def shelves():
    for x in (-.869,.869):
        box(x,0,1.133,.118,.461,2.266,dark)
        box(x,-.232,1.125,.085,.064,2.226,cut)
    for i in range(11):box((i-5)*.151,.202,1.1,.148,.052,2.16,oak)
    for k in range(6):
        z=.126+k*.416
        box(0,0,z,1.826,.485,.052,oak)
        box(0,-.235,z,1.833,.036,.063,cut)
        if k==5:break
        top=z+.026
        if k in (0,3):
            for i in range(6):
                bottle(-.66+i*.264,-.043,top,rand(.52,.9),[copper,teal,iron,leather][(i+k)%4])
        else:
            for i in range(16):
                if k==2 and i in (6,7,8,9):continue
                book(-.745+i*.097,rand(-.115,-.036),top,.089,rand(.21,.368),[leather,dark,teal,wool,oak][(i+k*2)%5])
    box(0,0,2.263,1.927,.54,.092,cut)
    box(0,0,2.334,1.973,.564,.061,dark)

def wardrobe():
    box(0,0,1.079,1.742,.678,2.14,dark)
    for x in (-.855,.0,.855):box(x,-.35,1.07,.089,.092,2.062,cut)
    for s in (-1,1):
        x=s*.425
        for k in range(5):box(x+(k-2)*.147,-.37,1.075,.144,.059,1.842,oak)
        for z in (.267,1.011,1.887):
            box(x,-.412,z,.747,.038,.071,dark)
            box(x+s*.156,-.442,z,.399,.034,.048,iron)
            for i in range(3):nail(x+s*(i*.149+.022),-.462,z,.016)
        rosette(x,-.43,1.45,.223,brass)
        nail(s*.126,-.448,.842,.042)
        hoop(s*.126,-.48,.793,.048,.009)
        box(0,0,1.071+s*1.025,1.911,.864,.138,cut)

def bed():
    box(0,0,.39,1.71,2.321,.247,dark)
    box(0,0,.588,1.627,2.18,.21,linen,.016)
    box(0,1.104,.945,1.716,.125,.86,oak)
    for s in (-1,1):
        box(s*.418,.776,.748,.736,.447,.141,linen,.016)
        for t in (-1,1):
            x=s*.833;y=t*1.091
            box(x,y,1.144,.117,.117,2.286,oak)
            for h in (.18,.794,2.162):post(x,y,h,.09,.047,brass)
            turned(x,y,2.27,[(0,.049),(.067,.098),(.111,.065),(.187,.003)],brass)
        box(s*.828,0,2.205,.108,2.231,.136,dark)
        box(0,s*1.104,2.205,1.753,.115,.141,cut)
    rosette(0,1.032,1.049,.231)
    for i in range(28):
        x=(i/27-.5)*1.749
        def v(dx,j):
            y=.478-j*.113
            return V((x+dx,y,.732+.016*sin(i*1.2+j*.25)-max(0,abs(x+dx)-.783)*3.2-max(0,-y-1.06)*2))
        for j in range(15):
            pts=[v(-.034,j),v(.034,j),v(.034,j+1),v(-.034,j+1)]
            add(pts,[(0,1,2),(0,2,3)],gold if j in (1,12) or i in (2,25) else wool,0)

def hearth():
    for s in (-1,1):
        for j in range(6):
            box(.851*s,0,.128+j*.256,rand(.334,.399),.858,.251,stone,.016)
    box(0,.386,.764,1.52,.112,1.51,mortar)
    box(0,0,.069,2.226,1.176,.138,stone,.016)
    box(0,0,1.472,2.153,.897,.243,stone,.016)
    box(0,0,1.634,2.236,.977,.12,cut)
    low=[V((x,y,1.698)) for x,y in [(-1,-.401),(1,-.401),(1,.406),(-1,.406)]]
    prism(low,[V((p.x*.538,p.y*.523+.164,2.96)) for p in low],plaster,.016)
    for i in range(4):cylinder((-.599,-.237+i*.132,.221),(.599,-.237+i*.132,.231),.087,dark,9)
    for j in range(13):
        post(rand(-.481,.481),rand(-.281,.149),.272,rand(.058,.136),rand(.223,.58),flame,7,0,.009)
    cylinder((0,0,.901),(0,0,1.414),.013,iron)
    hoop(0,0,.801,.206,.014,iron)
    turned(0,0,.483,[(0,.129),(.116,.238),(.239,.206),(.276,.173),(.299,.195)],iron)
    rosette(0,-.409,1.984,.223,brass)
    candle(-.786,-.289,1.704,.247);candle(-.582,-.289,1.704,.133)

def lamp():
    turned(0,0,0,[(0,.102),(.035,.117),(.087,.033),(.297,.028),(.331,.064)],brass)
    for i in (-1,1):
        for a,b in [((0,0,.144),(i*.146,0,.192)),((i*.146,0,.192),(i*.187,0,.285))]:
            cylinder(a,b,.016,brass,8)
        candle(.187*i,0,.275,.123 if i==1 else .185)
    candle(0,0,.329,.252)

def retort():
    for i in (-1,1):
        beam((i*.19,0,0),(i*.124,0,.386),.038,.06,iron)
    turned(0,0,.191,[(0,.172),(.065,.211),(.21,.205),(.281,.105),(.346,.087)],copper)
    post(0,0,.453,.137,.025,brass,24)
    cylinder((0,0,.517),(.466,0,.38),.052,copper,16,.003,.022)
    bottle(.466,0,0,.86,teal)
    candle(0,0,0,.083)

def foliage():
    turned(0,0,0,[(0,.127),(.259,.177),(.297,.173),(.306,.205),(.346,.204)],leather)
    post(0,0,.33,.182,.01,mortar)
    for i in range(33):
        a=i*2.399
        d=X*cos(a)+Y*sin(a);s=Z.cross(d)
        p=Z*.33+d*rand(.012,.115)
        h=rand(.207,.704);w=rand(.027,.068)
        q=p+d*rand(.071,.274)+Z*h
        mid=p.lerp(q,.56)+Z*.057
        add([p,mid-s*w,q,mid+s*w,mid+d*.027],[(0,1,4),(1,2,4),(2,3,4),(3,0,4)],leaf,0)

def chest():
    global part
    # Open, hollow oak case. The lid rotates about local X at the rear edge.
    box(0,0,.042,.909,.532,.081,dark)
    for s in (-1,1):
        for j in range(3):box(0,.237*s,.109+j*.102,.886,.044,.099,oak)
        box(s*.427,0,.21,.046,.528,.325,cut)
        for x in (-.338,.338):
            box(x,.268*s,.206,.067,.027,.337,iron)
            for z in (.087,.206,.344):nail(x,s*.285,z,.012)
        for y in (-.215,.215):
            box(.409*s,y,.059,.11,.099,.108,iron)
            box(.409*s,y,.101,.117,.106,.019,brass)
        box(0,s*.253,.363,.915,.064,.033,brass)
        hoop(s*.339,-.294,.211,.041,.009)
    box(0,-.278,.301,.143,.031,.126,iron)
    nail(0,-.31,.313,.033,brass);nail(0,-.327,.315,.014,iron)
    box(0,-.335,.296,.012,.014,.028,iron,.002)
    box(0,0,.105,.815,.412,.034,wool)
    part='Lid'
    box(0,0,.395,.922,.554,.044,dark)
    for j in range(12):
        def p(a):return V((0,.277*sin(a),.415+.176*cos(a)))
        a=-pi/2+pi*j/12;b=a+pi/12
        q=p(a);r=p(b)
        for x in (-.464,.419):
            section=[q+X*x,r+X*x,V((x,r.y,.414)),V((x,q.y,.414))]
            prism(section,[v+X*.045 for v in section],oak,.002)
        beam(q,r,.859,.02,cut,.003)
        for i in (-1,1):
            x=.337*i
            beam(q+X*x+Z*.012,r+X*x+Z*.012,.068,.035,iron,.003)
            if j%2==0:post(x,q.y,q.z+.024,.012,.014,brass,8)
    for x in (-.336,.336):
        cylinder((x-.068,.267,.373),(x+.068,.267,.373),.029,brass,12)
    box(0,-.284,.381,.084,.031,.146,brass,.004)
    part='Module'

def purse():
    turned(0,0,0,[(0,.083),(.017,.119),(.111,.146),(.178,.117),(.225,.054),(.268,.084)],leather,17)
    for i in range(16):
        a=i*tau/16
        post(.069*cos(a),.069*sin(a),.236,.017,rand(.029,.057),leather,7)
    for i in range(3):post(0,0,.212+i*.012,.073,.011,gold,18)
    nail(0,-.145,.105,.041)
    for j in range(7):
        a=j*2.39
        post(.174*cos(a),.174*sin(a),0,.035,.01,brass,13)

def scroll():
    cylinder((-.217,0,.062),(.217,0,.062),.061,vellum,22)
    for s in (-1,1):
        x=.208*s
        cylinder((x,0,.062),(x*1.11,0,.062),.068,brass,16)
        cylinder((x*1.11,0,.062),(x*1.178,0,.062),.028,cut,12)
    cylinder((-.039,0,.062),(.039,0,.062),.065,seal,16)
    post(0,-.019,.107,.041,.029,brass,10)
    post(0,-.019,.133,.029,.009,seal,10)

def row():
    for i in range(6):
        book(-.25+i*.098,0,0,.091,rand(.228,.36),[teal,wool,leather][i%3])

def leafdoor():
    # The origin sits on the low hinge at the west side of the opening.
    for j in range(8):box((j+.5)*.157,0,1.001,.154,.081,2,oak)
    # Tongue-and-groove joints keep the grooves dark even in full backlight.
    for j in range(1,8):box(j*.157,0,1.001,.032,.027,1.992,dark,.002)
    for s in (-1,1):
        for z in (.279,1.717):
            box(.624,s*.045,z,1.244,.053,.141,dark)
            box(.426,s*.078,z,.878,.026,.067,iron)
            for x in (.094,.25,.461,.732):nail(x,s*.092,z,.016)
        post(.025,0,1+s*.727,.055,.206,iron)
        beam((.09,s*.065,.343),(1.163,s*.065,1.648),.051,.109,cut)
        nail(1.104,s*.078,1.071,.048)
        hoop(1.105,s*.095,1.018,.059,.011)

def crown():
    for k in range(8):
        def at(i):return V((.408*cos(i*tau/8),.408*sin(i*tau/8),0))
        c=at(k)
        beam(c,at(k+1),.072,.083,iron)
        candle(c.x,c.y,.038,.136+k%3*.022,.028)
        if k%2==0:cylinder(c,Z*.447,.013,brass,7,0)
    post(0,0,.389,.036,.34,iron)
    turned(0,0,.338,[(0,.015),(.073,.075),(.137,.027)],brass)

def dried():
    cylinder((-.644,0,0),(.644,0,0),.023,cut,8)
    for j in range(5):
        d=V(((j-2)*.247,0,0))
        h=rand(.297,.518)
        for k in range(13):
            a=k*2.39
            v=V((cos(a),sin(a),0))
            w=v.cross(Z)*.037
            t=d+v*rand(.046,.125)-Z*rand(.234,h)
            mid=d.lerp(t,.584)
            add([d,mid+w,t,mid-w],[(0,1,2),(0,2,3)],leaf if (j+k)%4 else gold,0)
        post(d.x,0,-.106,.037,.039,leather,8)

def gable_end():
    low=[V((x,-.078,z)) for x,z in [(0,0),(8,0),(4,2.50)]]
    prism(low,[v+Y*.156 for v in low],plaster,.002)
    for i in range(1,8):box(i,0,(4-abs(i-4))*.3125,.124,.198,(4-abs(i-4))*.625,dark)
    for x in (0,8):beam((x,0,0),(4,0,2.5),.227,.144,oak)

def crate():
    for k in range(5):
        for z in (.033,.625):box(0,(k-2)*.137,z,.853,.134,.043,oak)
        for y in (-.32,.32): box(0,y,k*.112+.1,.87,.05,.106,oak)
        for x in (-.41,.41): box(x,0,k*.112+.1,.044,.58,.106,cut)
    for x in (-.38,.38):
        for y in (-.37,.37):
            box(x,y,.328,.085,.055,.646,dark)
            for z in (.072,.576):nail(x,y*1.082,z)
    for y in (-.36,.36):beam((-.34,y,.072),(.34,y,.584),.057,.072,cut)

def wagon():
    global part
    for i in range(-3,4): box(.191*i,0,.638,.186,2.38,.087,oak)
    for x in [-.636,.636]:
        beam((x,-1.03,.525),(x,2.42,.825),.089,.091,dark)
        for y in (-1.12,-.38,.38,1.12):
            post(x,y,.62,.053,.69,cut)
        for j in range(3): box(x,0,.728+.192*j,.066,2.39,.159,oak)
    for y in (-1.15,1.15):
        for j in range(3):box(0,y,.728+.192*j,1.236,.047,.159,dark)
    for y in (-.79,.79):
        cylinder((-.987,y,.494),(.987,y,.494),.069,iron)
        for x in (-.846,.846):
            part='Wheel'+str(len(pivots))
            pivots[part]=V((x,y,.494))
            cylinder((x-.114,y,.494),(x+.114,y,.494),.105,dark)
            for j in range(24):
                def rim(k,r):return (x,y+r*cos(k*tau/24),.494+r*sin(k*tau/24))
                if j%2==0:beam((x,y,.494),rim(j,.448),.038,.047,cut)
                beam(rim(j,.445),rim(j+1,.445),.087,.078,oak)
                beam(rim(j,.485),rim(j+1,.485),.019,.098,iron)
    part='Module'

def loom():
    for x in [-.92,.92]:
        box(x,0,.091,.156,1.20,.179,dark)
        beam((x,.34,.11),(x,.34,1.97),.122,.16,oak)
        beam((x,-.39,.08),(x,.34,1.27),.113,.128,cut)
        beam((x,-.51,.04),(x,-.51,.89),.092,.1,oak)
    for y,z in [(.34,1.826),(-.49,.846),(-.27,1.126)]:
        cylinder((-1.064,y,z),(1.064,y,z),.074,cut)
        for x in [-1,1]:cylinder((x-.02,y,z),(x+.02,y,z),.102,iron)
    for i in range(71):
        x=(i-35)*.021
        cylinder((x,-.27,1.19),(x,.34,1.90),.004,linen,5,0)
    for i in range(23):
        x=(i-11)*.064
        mat=teal if i%7 not in (0,1,6) else wool if i%7==0 else linen
        beam((x,-.27,1.176),(x,-.55,.89),.012,.063,mat,0)
        beam((x,-.55,.89),(x,-.595+rand(-.011,.011),.44+rand(0,.028)),.013,.064,mat,0)
        for offset in (-.021,0,.021):post(x+offset,-.59,.334,.006,.15,linen,5,0)

def stall():
    table()
    for x in [-1.34,1.34]:
        for y in [-.86,.86]:
            post(x,y,0,.052,2.28+.32*y,dark)
            hoop(x,y,1.59,.062,.007,brass)
        beam((x,-1.12,2.015),(x,1.06,2.832),.067,.073,cut)
    for y,z in [(-1.09,2.015),(1,2.81)]:beam((-1.49,y,z),(1.49,y,z),.064,.068,dark)
    for j in range(11):
        x=(j-5)*.274
        vs=[];fs=[]
        for i in range(9):
            y=-1.118+i*.278
            for k in range(5):
                vs.append((x+(k-2)*.069,y,2.504+.377*y-.118*sin(pi*i/8)+.019*cos(k*pi/2)))
                t=i*5+k
                if k*i:fs.append((t-6,t-5,t,t-1))
        mat=linen if j%2 else teal
        mat.use_backface_culling=False
        add(vs,fs,mat,0)
        add([(x-.136,-1.118,2.085),(x+.136,-1.118,2.085),(x+.135,-1.137,1.953),(x,-1.16,1.84),(x-.135,-1.137,1.953)],[(0,1,2,3,4)],mat,0)
    for j in range(5):
        cylinder((-.88+.435*j,-.4,1.044),(-.88+.435*j,.26,1.044),.129,[teal,wool,linen][j%3],14)
        cylinder((-.88+.435*j,-.42,1.044),(-.88+.435*j,-.395,1.044),.046,oak,12)

def grain():
    # A reusable patch of barley, in metre coordinates.
    for i in range(19):
        x,y=rand(-.47,.47),rand(-.46,.46)
        h=rand(.54,.91); b=rand(.04,.18)
        vs=[(x-.008,y,0),(x+.008,y,0),(x+b+.005,y,h),(x+b-.005,y,h),
            (x+b-.019,y,h),(x+b+.019,y,h),(x+b+.052,y,h+.148),(x+b+.04,y,h+.208)]
        add(vs,[(0,1,2,3),(4,5,6,7)],straw,0)
        for side in (-1,1):add([(x+b*.48,y-.021,h*.46),(x+b*.48,y+.021,h*.46),(x+b*.48+.207*side,y,h*.84)],[(0,1,2)],straw,0)

def fence():
    for x in [.04,1.98]:post(x,0,-.17,.064,1.28+rand(-.028,.051),oak,7,0)
    for z in [.41,.86]:beam((0,0,z),(2,0,z+.049),.056,.111,dark)

# Distant facade: low-poly open panels and separate timber, slate and window patches.
def skyline():
    def patch(v,m):add(v,[tuple(range(len(v)))],m,0)
    for y,side in [(0,-1),(8,1)]:
        def face(a,b,c,d,layer,m):
            yy=y+side*layer
            patch([(a,yy,c),(b,yy,c),(b,yy,d),(a,yy,d)],m)
        for i in range(5):
            x=i*2
            face(x,x+2,0,3.2,0,farStone)
            face(x,x+2,3.2,6.42,0,farLime)
            for z in [3.23,6.35]:face(x,x+2,z-.085,z+.085,.024,farOak)
            face(x,x+.135,3.2,6.4,.022,farOak)
            a=y+side*.04
            patch([(x,a,3.31),(x+.157,a,3.31),(x+2,a,6.14),(x+2,a,6.35)],farOak)
            for z in (0,3.2):
                if z==0 and i==3:face(6.31,7.69,0,2.42,.076,farOak)
                elif i%2==0:
                    face(x+.39,x+1.61,z+.82,z+2.55,.074,farOak)
                    for k in [0,.5]:face(x+.56+k,x+.95+k,z+.97,z+2.41,.084,window)
        for i in range(6):
            def ry(t):return 4+side*(4.49-t*.75)
            patch([(-.235,ry(i),6.21+i*.46),(10.235,ry(i),6.21+i*.46),(10.235,ry(i+1),6.685+i*.46),(-.235,ry(i+1),6.685+i*.46)],farRoof)
    for x in (0,10):
        for j in range(4):
            y=j*2
            patch([(x,y,0),(x,y+2,0),(x,y+2,3.2),(x,y,3.2)],farStone)
            patch([(x,y,3.2),(x,y+2,3.2),(x,y+2,6.4),(x,y,6.4)],farLime)
            u=x+(.03 if x else -.03)
            patch([(u,y,3.2),(u,y+.14,3.2),(u,y+.14,6.4),(u,y,6.4)],farOak)
        patch([(x,0,6.4),(x,8,6.4),(x,4,9)],farOak)

    # Offset quarries, mitred side braces, window mullions and three broken courses per metre.
    # This cheaper intermediate shell is exchanged for the full-depth fieldstones at the door.
    for side in (-1,1):
        for flank in (True,False):
            span=8 if flank else 10
            def pane(u,h,d=0):
                return (5+side*(5+d),u,h) if flank else (u,4+side*(4+d),h)
            def panel(x0,x1,z0,z1,d,mat):
                patch([pane(x0,z0,d),pane(x1,z0,d),pane(x1,z1,d),pane(x0,z1,d)],mat)
            for j in range(10):
                u=0
                while u<span-.03:
                    v=min(span,u+rand(.4,.82))
                    z=.318*j
                    if not (not flank and side==-1 and 6.1<(u+v)/2<7.8 and z<2.39):
                        d=rand(.018,.056)
                        patch([pane(u,z+.017,d),pane(v-.025,z+.018,d),pane(v-.005,z+.3,d),pane(u+.018,z+.314,d)],farStone)
                        patch([pane(u,z+.017,d),pane(v-.025,z+.018,d),pane(v, z+.003,.001),pane(u,z+.002,.001)],farOak)
                    u=v
            for z in [3.18,5.93,6.37]:panel(0,span,z-.076,z+.068,.086,farOak)
            for i in range(0,span,2):
                panel(i,i+.128,3.2,6.45,.089,farOak)
                if flank:
                    patch([pane(i,3.41,.08),pane(i+.18,3.41,.08),pane(i+1.97,5.84,.08),pane(i+1.813,5.84,.08)],farOak)
                if (flank and i in (2,4)) or (not flank and i%4==0):
                    for z in [0,3.2]:
                        x=i+1
                        panel(x-.66,x+.66,z+.83,z+2.56,.101,farOak)
                        for off in [-.48,.06]:
                            for h in (1,1.73):panel(x+off,x+off+.39,z+h,z+h+.65,.118,window)
                        panel(x-.75,x+.75,z+.83,z+.953,.14,farOak)
            if flank:
                for i in range(7):
                    k=i+1
                    panel(k,k+.123,6.4,8.94-abs(k-4)*.615,.096,farLime)
        for i in range(17):
            y=(i+.5)*.473
            patch([(-.06,y,6.31),(-.06,y+.17,6.31),(-.06,y+.17,6.62),(-.06,y,6.61)],farOak)
    for x in [6.36,7.63]:
        patch([(x,-.1,0),(x+.142,-.1,0),(x+.142,-.1,2.38),(x,-.1,2.38)],farOak)
    for i in range(6):
        x=6.43+.195*i
        patch([(x,-.091,0),(x+.184,-.091,0),(x+.184,-.091,2.19),(x,-.091,2.19)],farRoof)
    for x in [2.4,3.07]:patch([(x,3,7.6),(x,3,9.78),(x,3.63,9.78),(x,3.63,7.6)],farStone)
    for y in [3,3.63]:patch([(2.4,y,7.6),(2.4,y,9.78),(3.07,y,9.78),(3.07,y,7.6)],farStone)

straw=material('Straw',(.69,.425,.103),.8)
farStone,farLime,farOak,farRoof=[material('LOD_'+k,c,.85,graded=True) for k,c in [
 ('Stone',(.32,.255,.196)),('Lime',(.716,.554,.321)),('Wood',(.123,.045,.02)),('Roof',(.25,.095,.044))]]
for m in [straw,farStone,farLime,farOak,farRoof,window]:m.use_backface_culling=False

# Courtyard equipment and hand tools. North = +Y, up = +Z.
def well():
    for k in range(5):
        for i in range(15):
            a=tau*(i+.48*(k%2))/15
            def stonepoint(angle,r,z):
                return V((r*cos(angle),r*sin(angle),z))
            r=rand(.96,1.04)+(.078 if k==4 else 0)
            ring=[(a-.20,.682),(a-.205,r),(a+.205,r),(a+.20,.682)]
            z=k*.204-.125
            prism([stonepoint(t,s,z) for t,s in ring],[stonepoint(t,s,z+rand(.181,.207)) for t,s in ring],stone,.012)
    post(0,0,.228,.717,.055,pond,32,0)
    for x in [-.988,.988]:
        box(x,0,1.63,.179,.216,3.36,dark)
        for h in [.958,1.92,2.4]:box(x,0,h,.206,.24,.062,iron,.008)
        for s in [-1,1]:
            beam((x,0,2.08),(x,.77*s,2.784),.097,.12,oak)
            beam((x,0,3.39),(x,1.31*s,2.56),.114,.133,dark)
    cylinder((-1.23,0,2.18),(1.4,0,2.18),.108,oak)
    for i in range(16):
        x=-.22+i*.028
        cylinder((x,0,2.18),(x+.026,0,2.18),.148,vellum,16,.003)
    cylinder((0,-.139,2.17),(0,-.139,.25),.018,vellum)
    beam((1.377,0,2.18),(1.377,0,1.766),.062,.07,iron)
    cylinder((1.377,0,1.783),(1.657,0,1.783),.041,cut)
    for s in (-1,1):
        for i in range(6):
            for j in range(11):
                x=-1.42+.26*j; y=.218*i
                v=[V((x+u,s*(y+v),3.49-.635*(y+v)-.044*i/6+rand(-.011,.011))) for u,v in [(0,0),(.251,0),(.255,.31),(.034,.32)]]
                prism(v,[q+Z*.047 for q in v],slate,.004)
    cylinder((-1.5,0,3.54),(1.5,0,3.54),.081,dark)

def bucket():
    for i in range(16):
        a=tau*i/16
        def arc(r,z):
            return [V((cos(t)*u,sin(t)*u,z)) for t,u in [(a-.19,r),(a+.19,r),(a+.19,r-.019),(a-.19,r-.019)]]
        prism(arc(.146,0),arc(.187,rand(.297,.318)),cut if i%4==0 else oak,.003)
    post(0,0,.017,.142,.019,dark,16,.001)
    for h in [.043,.24]:
        for j in range(20):
            def rim(i):return V((cos(i*tau/20),sin(i*tau/20),0))*(.15+h*.137)+Z*h
            cylinder(rim(j),rim(j+1),.012,iron,6,0)
    for j in range(14):
        def arcpos(i):return (.19*cos(i*pi/14),0,.278+.226*sin(i*pi/14))
        cylinder(arcpos(j),arcpos(j+1),.011,iron,7,0)
    cylinder((-.073,0,.493),(.073,0,.493),.023,cut)

def sled():
    for x in [-.586,.586]:
        v=[V((x,y,z)) for y,z in [(-1.32,.08),(.81,.08),(1.09,.15),(1.32,.31),(1.39,.51),(1.37,.66),(1.23,.75)]]
        for a,b in zip(v,v[1:]):
            beam(a,b,.098,.125,cut)
            beam(a-Z*.064,b-Z*.064,.106,.017,iron,.002)
        for y in [-.98,-.19,.67]:
            beam((x,y,.086),(x,y+.05,.51),.112,.105,oak)
            box(0,y,.49,1.41,.138,.13,dark)
        for y in [-1.12,1.036]:post(x,y,.502,.043,.47,oak)
        box(x,0,.874,.061,2.26,.104,oak)
    for i in range(7):box((i-3)*.188,0,.583,.181,2.34,.08,cut if i%2 else oak)
    for y in [-1.115,1.059]:box(0,y,.782,1.217,.097,.236,dark)
    for x in [-.555,.555]:cylinder((x,1.188,.556),(0,2.26,.62),.017,leather,8,0)

def axe():
    beam((0,0,-.38),(.041,.02,.43),.049,.055,cut)
    for i in range(13):post(.008,0,-.326+.013*i,.034,.011,leather,8,0)
    a=[V((x,-.034,z)) for x,z in [(-.23,.175),(-.132,.255),(.114,.27),(.123,.387),(-.111,.406),(-.251,.465),(-.267,.32)]]
    prism(a,[v+Y*.068 for v in a],iron,.007)
    for h in [.304,.371]:nail(.034,-.04,h,.015,brass)

def fir():
    cylinder((0,0,-.12),(.04,0,6.32),.198,dark,9,0,.025)
    for i in range(74):
        t=i*2.39
        z=1.19+i*.068
        r=(6.76-z)*rand(.18,.34)
        tip=V((r*cos(t),r*sin(t),z-r*.33))
        base=V((.04,0,z))
        cylinder(base,tip,.023,oak,5,0,.006)
        for j in range(5):
            q=base.lerp(tip,j*.194)
            u=V((-sin(t),cos(t),0))*(.08+r*.21)
            d=V((cos(t),sin(t),-.73))*.54
            add([q,q-u+d*.45,q+d,q+u+d*.45,q+Z*.18],[(0,1,4),(1,2,4),(2,3,4),(3,0,4)],leaf,0)

pond=material('WellWater',(.038,.141,.174),.18)

anchors={'DiningChair':('Seat',(0,0,.46)), 'Bed':('Sleep',(0,0,.74)), 'ChildBed':('Sleep',(0,0,.5))}
generators={
 'MarketStall':stall,'Loom':loom,'Wagon':wagon,'Crate':crate,'Grain':grain,'Hedge':fence,'Distant':skyline,
 'Chimney':stack,'Eave':eave,'Shutter':shutter,'Sconce':sconce,'Cask':cask,'DiningChair':chair, 'ChildBed':cot,
  "DoorLeaf":leafdoor,"Chandelier":crown,"DryingRack":dried,
 'StoneWall':lambda:wall('Stone'),'StoneWindow':lambda:wall('Stone','Window'),
 'TimberWall':lambda:wall('Timber'),'TimberWindow':lambda:wall('Timber','Window'),
 'Partition':lambda:wall('Timber'),'Doorway':lambda:wall('Timber','Door'),
 'FrontDoor':lambda:wall('Stone','Portal'),'OakFloor':floor,'Stair':stairs,
 'Balustrade':lambda:rail((0,0,0),(2,0,0)), 'Roof':roof, 'Gable':gable_end,
 'Tapestry':banner,'Rug':carpet,'Table':table,'Stool':stool,'Bookcase':shelves,
 'Wardrobe':wardrobe,'Bed':bed,'Hearth':hearth,'Candelabrum':lamp,'Alembic':retort,
 'Herbs':foliage,'Books':row,'Chest':chest,'CoinPurse':purse,
 'Prop_Village_Well':well,'Prop_Water_Bucket':bucket,'Prop_Winter_Sled':sled,'Prop_Axe':axe,'Prop_Fir':fir,
 'Potion':lambda:bottle(0,0,0,1.07,glass,True),'Scroll':scroll,
}
# Each Blender collection contains one kit component at its insertion point.
# Separate GLBs keep the local corner origin regardless of the scene layout.
bpy.context.preferences.filepaths.save_version=0
catalogue={}
for name,build in (generators.items() if __name__ == '__main__' else []):
    # Keep the optional LOD independent of the full-resolution geometry seed.
    before=rng.getstate()
    build()
    meshes=assemble(name)
    if name=='Distant':rng.setstate(before)
    coll=bpy.data.collections.new("KIT_"+name)
    scene.collection.children.link(coll)
    for obj in meshes:
        coll.objects.link(obj)
        scene.collection.objects.unlink(obj)
        if '_Collision_' in obj.name:
            obj.display_type='WIRE'
            obj.hide_render=True
    if name in anchors:
        label,pos=anchors[name]
        obj=bpy.data.objects.new('SOCKET_'+label,None)
        obj.location=pos
        obj.empty_display_size=.1
        coll.objects.link(obj)
        meshes.append(obj)
    catalogue[name]=meshes
if catalogue:
    import sys
    sys.path.insert(0,str(Path(__file__).resolve().parent))
    import Fraktur
    for name,meshes in catalogue.items():
        Fraktur.export(name,meshes,out,material,options)

# Character stage uses a fresh scene after saving all building modules.
"""Rigged village inhabitants for Blender 4.3.2, metre scale, facing -Y."""
import bpy, bmesh, sys, math, random
from pathlib import Path
from math import sin,cos,pi,tau
from mathutils import Vector as V, Euler

root=Path.cwd()
out=root/'assets'/'modules'
out.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.render.fps=24
sc.unit_settings.system='METRIC'


def costume(label,colour,metal=0):
    m=bpy.data.materials.new('M_'+label)
    m.use_nodes=True
    t=m.node_tree
    bs=t.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value=(*colour,1)
    bs.inputs['Roughness'].default_value=.31 if metal else .73
    bs.inputs['Metallic'].default_value=metal
    return m
materials=[
    costume('Cloth_Wool_Tunic',(.315,.43,.48)),
    costume('Cloth_Wool_Mantle',(.52,.175,.064)),
    costume('Skin',(.58,.264,.141)),
    costume('Hair',(.066,.025,.014)),
    costume('Shoes',(.086,.033,.016)),
    costume('Buckle',(.69,.37,.09),.7),
    costume('Eyes',(.019,.011,.008)),
    costume('Linen',(.704,.528,.337)),
    costume('Mouth',(.279,.069,.049))]
rng=random.Random(44)

def character(child, actions=None):
    code='Humanoid_Rig' if actions else ('Child' if child else 'Adult')
    S=.675 if child else 1.0
    F=.885 if child else 1.0
    A=.76 if child else 1.0
    hip=.906*S
    chest=hip+.495*A
    neck=chest+.111*A
    head=neck+.115*F
    crown=head+.133*F
    verts=[]; faces=[]; ids=[]; weights=[]
    bones={}
    def joint(name,parent,a,b):
        bones[name]=(parent,V(a),V(b))
    joint('Pelvis',None,(0,0,hip),(0,0,hip+.121*A))
    joint('Spine','Pelvis',(0,0,hip+.095*A),(0,0,neck))
    joint('Head','Spine',(0,0,neck),(0,0,crown))
    def ringform(bone,mat,rows,sides=12,fold=0):
        # z, radius x, radius y, x, y. Irregular longitudinal pleats follow the garment.
        start=len(verts)
        for k,r in enumerate(rows):
            z,rx,ry,cx,cy=r[:5]
            for i in range(sides):
                t=tau*i/sides
                scale=1+fold*(sin(7*t+z*2)+.32*sin(11*t-z*6))
                verts.append((cx+rx*cos(t)*scale,cy+ry*sin(t)*scale,z+fold*.011*sin(t*5)))
                weights.append(r[5] if len(r)>5 else {bone:1})
                if k:
                    a=start+(k-1)*sides+i;b=start+(k-1)*sides+(i+1)%sides
                    faces.append((a,b,b+sides,a+sides));ids.append(mat)
        faces.extend([tuple(reversed(range(start,start+sides))),tuple(range(len(verts)-sides,len(verts)))])
        ids.extend([mat,mat])
    def oval(bone,mat,x,y,z,w,d,h,n=10):
        ringform(bone,mat,[(z+h*sin(t),w*cos(t),d*cos(t),x,y) for t in (-1.47,-.82,0,.82,1.47)],n)
    def torso(mat,rings,pleat=.06):
        ringform('Spine',mat,[(hip+z*A,rx*A,ry*A,0,y*A,{'Pelvis':1-m,'Spine':m}) for z,rx,ry,y,m in rings],24,pleat)
    torso(0,[(-.095,.174,.14,0,0),(-.08,.17,.133,0,0),(.05,.164,.125,0,0),(.142,.133,.097,0,.55),(.198,.175,.135,0,.95),(.211,.158,.118,0,1),(.372,.192,.141,-.012,1),(.493,.211,.119,0,1),(.55,.107,.079,0,1)])
    torso(4,[(.095,.16,.126,0,.3),(.11,.163,.127,0,.3),(.16,.154,.118,0,.6),(.172,.147,.117,0,.66)],.01)
    oval('Spine',5,0,-.124*A,hip+.136*A,.042*A,.012*A,.034*A)
    oval('Spine',4,-.127*A,-.084*A,hip+.053*A,.069*A,.057*A,.093*A)
    torso(1,[(.36,.246,.151,.02,1),(.371,.249,.16,.02,1),(.462,.274,.175,.018,1),(.52,.248,.168,.02,1),(.571,.154,.135,.015,1),(.611,.098,.099,0,1)],.057)
    torso(7,[(.369,.249,.165,.018,1),(.39,.256,.166,.018,1)],.042)
    torso(1,[(.49,.114,.092,.084,1),(.55,.17,.112,.064,1),(.63,.122,.11,.056,1)],.1)
    for i in range(6):
        x=(i-2.5)*.021*A
        oval('Spine',7,x,-.147*A,hip+(.272+.026*(i%2))*A,.012*A,.008*A,.005*A,6)
    for i in range(5):
        oval('Spine',5,-.05*A,-.147*A,hip+(.213+.031*i)*A,.007*A,.008*A,.007*A,6)
    oval('Spine',5,.078*A,-.15*A,chest-.013*A,.034*A,.013*A,.037*A)
    oval('Spine',2,0,0,neck-.016*A,.067*A,.068*A,.11*A)
    for s,suffix in [(-1,'.L'),(1,'.R')]:
        x=s*.091*A
        thigh='Thigh'+suffix
        shin='Shin'+suffix
        foot='Foot'+suffix
        upper='Arm'+suffix
        lower='Forearm'+suffix
        joint(thigh,'Pelvis',(x,0,hip),(x,-.012*S,.493*S))
        joint(shin,thigh,(x,-.012*S,.493*S),(x,0,.107*S))
        joint(foot,shin,(x,0,.107*S),(x,-.16*S,.052*S))
        joint(upper,'Spine',(s*.202*A,0,chest),(s*.261*A,0,chest-.282*A))
        joint(lower,upper,(s*.261*A,0,chest-.282*A),(s*.279*A,-.025*A,chest-.58*A))
        if actions:
            joint('Socket_'+('Right' if s>0 else 'Left')+'Hand',lower,
                  (s*.279,-.044,chest-.604),(s*.279,-.127,chest-.604))
        ringform(thigh,4,[(z*S,r*A,r*A*1.1,x,y*S,{thigh:q,shin:1-q}) for z,r,y,q in [(.22,.047,0,0),(.433,.063,0,.03),(.48,.073,-.015,.39),(.51,.076,-.016,.75),(.709,.092,0,1),(.883,.097,0,1),(.958,.087,.005,1)]],12,.044)
        ringform(thigh,0,[(z*S,r*A,r*A*1.18,x,0) for z,r in [(.685,.095),(.7,.094),(.85,.112),(.964,.092)]],16,.06)
        ringform(shin,4,[(z*S,r*A,r*A,x,0) for z,r in [(.062,.065),(.132,.065),(.175,.05),(.316,.084),(.321,.086),(.386,.079)]],14,.04)
        for z,r in [(.347,.087),(.175,.067)]:
            ringform(shin,7,[(z*S,r*A,r*A,x,0),((z+.022)*S,r*A,r*A,x,0)])
        ringform(foot,4,[(z*S,r*A,d*S,x,y*S) for z,r,d,y in [(.006,.071,.149,-.068),(.011,.079,.159,-.071),(.035,.078,.164,-.073),(.084,.077,.156,-.072),(.105,.068,.107,-.045),(.164,.055,.061,0)]],14)
        ringform(upper,0,[(chest-z*A,r*A,r*A,s*cx*A,cy*A,{upper:q,lower:1-q}) for z,r,cx,cy,q in [(.545,.046,.276,-.024,0),(.51,.059,.276,-.023,0),(.376,.064,.272,-.01,0),(.324,.083,.265,0,.05),(.277,.076,.26,0,.49),(.213,.079,.249,0,1),(.127,.095,.235,0,1),(.034,.091,.207,0,1),(-.026,.061,.192,0,1)]],16,.087)
        ringform(lower,7,[(chest-z*A,r*A,r*A,s*.277*A,-.026*A) for z,r in [(.55,.048),(.536,.054),(.495,.058)]])
        oval(lower,2,s*.279*A,-.032*A,chest-.602*A,.037*A,.053*A,.084*A)
        oval(lower,2,s*.25*A,-.066*A,chest-.594*A,.019*A,.026*A,.056*A,8)
        for k in range(4):oval(lower,2,s*.275*A,(-.064+k*.02)*A,chest-(.652+sin(k)*.007)*A,.013*A,.012*A,.044*A,6)
    def face(mat,x,y,z,w,d,h,n=10):oval('Head',mat,x*F,y*F,head+z*F,w*F,d*F,h*F,n)
    # Cheek, eye sockets, chin and brow are distinct cross sections.
    profile=[(-.131,.031,.047,-.044),(-.122,.053,.066,-.03),(-.09,.076,.088,-.013),(-.061,.088,.1,-.005),(-.032,.094,.1,-.004),(-.011,.092,.092,-.002),(.007,.093,.104,-.001),(.055,.096,.105,.004),(.099,.086,.091,.011),(.126,.04,.05,.01)]
    ringform('Head',2,[(head+z*F,w*F,d*F,0,y*F) for z,w,d,y in profile],22)
    face(2,0,-.099,-.034,.015,.022,.035)
    face(2,0,-.114,-.051,.019,.016,.012)
    face(8,0,-.104,-.078,.027,.005,.006)
    for s in (-1,1):
        face(2,s*.094,.005,-.032,.016,.018,.031)
        face(7,s*.037,-.09,-.019,.019,.007,.0085)
        face(6,s*.036,-.096,-.019,.008,.004,.008)
        face(3,s*.038,-.095,-.001,.023,.005,.005)
        face(3,s*.088,.013,.028,.024,.075,.069)
    face(3,0,.048,.045,.108,.086,.113)
    for i in range(9):
        x=(i-4)*.02
        face(3,x,-.076+.037*abs(x)/.08,.059+.014*sin(i*1.1),.027,.036,.053)
        face(3,x,.093+.014*sin(i),-.045,.029,.041,.117 if child else .156)
    # Knitted coif and rolled hem.
    ringform('Head',1,[(head+z*F,r*F,d*F,0,y*F) for z,r,d,y in [(.049,.111,.115,.014),(.073,.121,.137,.02),(.119,.112,.117,.037),(.144,.093,.101,.06),(.179,.048,.053,.077),(.181,.021,.022,.081)]],20,.045)
    ringform('Head',7,[(head+z*F,r*F,(r+.015)*F,0,.017*F) for z,r in [(.043,.112),(.045,.122),(.066,.12),(.068,.115)]],18)
    mesh=bpy.data.meshes.new('SK_'+code)
    mesh.from_pydata(verts,[],faces)
    mesh.update()
    for m in materials:mesh.materials.append(m)
    uv=mesh.uv_layers.new(name='UVMap')
    for f,index in zip(mesh.polygons,ids):
        f.use_smooth=True
        f.material_index=index
        for li in f.loop_indices:
            x,y,z=verts[mesh.loops[li].vertex_index]
            uv.data[li].uv=((x+y*.6)*1.5,z*1.5+y*.3)
    obj=bpy.data.objects.new(mesh.name,mesh)
    sc.collection.objects.link(obj)
    armature=bpy.data.armatures.new('Rig_'+code)
    rig=bpy.data.objects.new(armature.name,armature)
    sc.collection.objects.link(rig)
    bpy.context.view_layer.objects.active=rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    for name,(parent,a,b) in bones.items():
        bone=armature.edit_bones.new(name);bone.head=a;bone.tail=b
        if parent:bone.parent=armature.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    for name in bones:
        group=obj.vertex_groups.new(name=name)
        for i,weights_i in enumerate(weights):
            if weights_i.get(name,0):group.add([i],weights_i[name],'REPLACE')
    sub=obj.modifiers.new('Anatomy','SUBSURF')
    sub.levels=sub.render_levels=1
    dis=obj.modifiers.new('Linen and leather','DISPLACE')
    dis.texture=bpy.data.textures.new('Cloth grain',type='CLOUDS')
    dis.texture.noise_scale=.074
    dis.strength=.0028
    skin=obj.modifiers.new('Skin','ARMATURE')
    skin.object=rig;obj.parent=rig
    anim=rig.animation_data_create()
    if actions:
        actions.animate(rig,actions.HUMAN,actions.human,'Pelvis')
        actions.export(obj,rig,'Char_Humanoid_Rig')
        return
    for label,frames in [('Idle',72),('Walk',24),('Run_Play',16),('Work',48),('Sit',72),('Sleep',96)]:
        track=anim.nla_tracks.new()
        track.name=label
        track.mute=True
        act=bpy.data.actions.new(code+'_'+label)
        anim.action=act
        for k in range(13):
            t=tau*k/12
            at=1+k*frames//12
            rot={}
            offset=V((0,0,0))
            rot['Spine']=(.024*sin(t),.012*cos(t),.032*sin(t))
            rot['Head']=(.022*sin(t),.028*cos(t),.134*sin(t))
            if label in ('Walk','Run_Play'):
                run=label=='Run_Play'
                offset.z=(.018 if not run else .039)*abs(cos(t))*S
                rot['Spine']=(.18 if run else .049,0,.113*sin(t))
                rot['Head']=(-.113 if run else -.019,0,-.083*sin(t))
            if label=='Work':
                rot['Spine']=(.18+.16*sin(t),.035,.13*cos(t))
                rot['Head']=(.25,0,.06*cos(t))
            if label=='Sit':
                offset.z=.46+.087*A-hip
                rot['Spine']=(.042+.043*sin(t),0,.072*cos(t))
                rot['Head']=(.058*sin(2*t),.04*cos(t),.231*sin(t))
            if label=='Sleep':
                offset.z=.125*A-hip
                rot['Pelvis']=(-pi/2,0,0)
                rot['Spine']=(.015*sin(t),0,0)
                rot['Head']=(.054,0,.235)
            for s,l in [(-1,'.L'),(1,'.R')]:
                thigh,shin,arm,fore,foot=0,0,.02,.13,0
                if label in ('Walk','Run_Play'):
                    thigh=(.31 if not run else .69)*sin(t)*s+(.25 if run else .079)
                    shin=-(.087+max(0,s*cos(t))*(1.12 if run else .52))
                    foot=-.6*(thigh+shin)
                    arm=-s*sin(t)*(.68 if run else .28)-.13
                    fore=.99 if run else .311
                if label=='Sit':
                    thigh=pi/2+.065
                    shin=-pi/2-.157
                    arm=.48+.221*sin(t)*s
                    fore=.712+.326*cos(t)*s
                    foot=.092
                if label=='Work':arm=.44+.267*cos(t)*s;fore=.69+.23*sin(t)
                if label=='Sleep':arm=.106;fore=.286
                rot['Thigh'+l]=(-thigh,-s*.014,0)
                rot['Shin'+l]=(-shin,0,0)
                rot['Foot'+l]=(-foot,0,0)
                rot['Arm'+l]=(-arm,-s*.061,s*.11)
                rot['Forearm'+l]=(-fore,s*.036,-s*.143)
            for name,b in rig.pose.bones.items():
                orientation=b.bone.matrix_local.to_quaternion()
                b.rotation_mode='QUATERNION'
                b.rotation_quaternion=orientation.inverted() @ Euler(rot.get(name,(0,0,0))).to_quaternion() @ orientation
                b.keyframe_insert('rotation_quaternion',frame=at)
                if name=='Pelvis':
                    b.location=orientation.inverted()@offset
                    b.keyframe_insert('location',frame=at)
        anim.action=None
        track.strips.new(label,1,act)
    for t in anim.nla_tracks:t.mute=False
    bpy.ops.object.select_all(action='DESELECT')
    rig.select_set(True);obj.select_set(True)
    sc.frame_set(1)
    if child:
        sibling=bpy.data.objects['Rig_Adult']
        sibling.location.x=-1.38
        for arm in [rig,sibling]:
            for track in arm.animation_data.nla_tracks:track.mute=track.name!='Idle'
        sc.frame_set(1)

        for track in anim.nla_tracks:track.mute=False
    bpy.ops.export_scene.gltf(filepath=str(out/f'Char_{code}.glb'),export_format='GLB',use_selection=True,
         export_apply=True,export_skins=True,export_animations=True,export_animation_mode='NLA_TRACKS',
         export_force_sampling=True)
for youth in ([False,True] if __name__ == '__main__' else []):
    character(youth)
