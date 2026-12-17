"""Deterministic bisect planes for both architectural kits. Run via Siedlung.py / Bauweisen.py."""
import bpy, bmesh, random
from mathutils import Vector as V

def fracture(asset,meshes,material):
    if asset in ('Distant','DistantKate','Prop_Axe'):return []
    scene=bpy.context.scene
    mats=[]
    for name,color,rough in [
        ('Debris',(.312,.171,.072),.76),('Fracture_Core',(.72,.442,.182),.93),
        ('Stone_Core',(.526,.442,.367),.91),('Stone_Debris',(.251,.22,.186),.88),
        ('Glass_Break',(.313,.718,.67),.216)]:
        mats.append(bpy.data.materials.get('M_'+name) or material(name,color,rough))
    exterior,broken,chips,rockface,glasscut=mats
    # Work on the actual joined source topology, before surface noise and smoothing.
    # Bisect both sides of each plane, filling the newly exposed cut loops.
    rng2=random.Random('Bruch/'+asset)
    bm=bmesh.new()
    for obj in meshes:
        if obj.type!='MESH' or '_Collision_' in obj.name:continue
        vs=[bm.verts.new(v.co+obj.location) for v in obj.data.vertices]
        for f in obj.data.polygons:
            try:bm.faces.new([vs[i] for i in f.vertices])
            except ValueError:pass
    bm.normal_update()
    def bounds(m):
        axes=list(zip(*(v.co[:] for v in m.verts)))
        return V(list(map(min,axes))),V(list(map(max,axes)))
    def split(src):
        low,high=bounds(src)
        axis=max(range(3),key=lambda j:high[j]-low[j])
        for attempt in range(10):
            norm=V([rng2.uniform(-.27,.27) for _ in range(3)])
            norm[axis]=1.
            center=low.lerp(high,rng2.uniform(.35,.65))
            sides=[]
            for outer in [True,False]:
                m=src.copy()
                res=bmesh.ops.bisect_plane(m,geom=list(m.verts)+list(m.edges)+list(m.faces),dist=.000003,plane_co=center,plane_no=norm.normalized(),clear_outer=outer,clear_inner=not outer)
                cut=[e for e in res['geom_cut'] if isinstance(e,bmesh.types.BMEdge) and e.is_valid and e.is_boundary]
                if cut:
                    cap=bmesh.ops.holes_fill(m,edges=cut,sides=0)
                    for f in cap['faces']:f.material_index=1
                dead=[v for v in m.verts if not v.link_faces]
                if dead:bmesh.ops.delete(m,geom=dead,context='VERTS')
                sides.append(m)
            if all(len(m.faces)>2 for m in sides):
                src.free()
                return sides
            for m in sides:m.free()
        raise RuntimeError('Kein Schnitt '+asset)
    pieces=[bm]
    count=8 if asset in ['StoneWall','StoneWindow','Roof','Stair','Wagon','MarketStall','TimberWall','TimberWindow','Prop_Village_Well'] else 6
    while len(pieces)<count:
        i=max(range(len(pieces)),key=lambda i:len(pieces[i].faces))
        pieces.extend(split(pieces.pop(i)))
    hidden=bpy.data.objects.new('Hidden_'+asset,None)
    scene.collection.objects.link(hidden)
    hidden['fractures']=count
    out=[hidden]
    hard=asset.startswith('Stone') or asset in ('Hearth','Petschka','KateChimney','Chimney','Prop_Village_Well')
    for i,m in enumerate(pieces,1):
        name=f'SM_{asset}_Fractured_{i:02d}'
        low,high=bounds(m)
        mid=(low+high)*.5
        bmesh.ops.translate(m,verts=list(m.verts),vec=-mid)
        if not any(f.material_index==1 for f in m.faces):
            min(m.faces,key=lambda f:abs(f.calc_center_median().length)).material_index=1
        m.normal_update()
        geom=bpy.data.meshes.new(name)
        geom.materials.append(rockface if hard else exterior)
        geom.materials.append(chips if hard else glasscut if asset in ('Potion','Alembic') else broken)
        m.to_mesh(geom);m.free()
        obj=bpy.data.objects.new(name,geom)
        scene.collection.objects.link(obj)
        obj.parent=hidden;obj.location=mid
        obj['anchor']=[mid.x,mid.z,-mid.y]
        obj.scale=(0,0,0)
        obj['shard']=i;obj['initiallyHidden']=True
        obj['halfExtents']=[max(.012,.5*s) for s in high-low]
        if len(geom.polygons)>160:
            mod=obj.modifiers.new('Debris budget','DECIMATE')
            mod.ratio=max(.035,min(1,145/len(geom.polygons)))
        bevel=obj.modifiers.new('Fresh edge','BEVEL')
        bevel.segments=1;bevel.width=.004 if hard else .002
        bevel.limit_method='ANGLE';bevel.angle_limit=.93
        bevel.material=1
        out.append(obj)
    # glTF has no standard visibility flag in core 2.0. The intact hierarchy alone draws.
    hidden['initiallyHidden']=True
    return out


def export(name,objects,out,material,options):
    shards=fracture(name,objects,material)
    bpy.ops.object.select_all(action='DESELECT')
    for obj in [*objects,*shards]:obj.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(out/(name+'.glb')),export_extras=True,**options)
