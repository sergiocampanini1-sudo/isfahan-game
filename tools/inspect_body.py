import bpy,sys
from mathutils import Vector
p=sys.argv[sys.argv.index('--')+1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=p)
for o in bpy.data.objects:
    print('OBJ',o.name,o.type,[round(v,3) for v in o.scale],[round(v,3) for v in o.rotation_euler], o.parent.name if o.parent else None)
    if o.type=='MESH':
        ws=[o.matrix_world@v.co for v in o.data.vertices]
        print('   verts',len(ws),'bbox',[round(min(w[i] for w in ws),3) for i in range(3)],[round(max(w[i] for w in ws),3) for i in range(3)],'mats',[m.name for m in o.data.materials],'vgroups',len(o.vertex_groups))
    if o.type=='ARMATURE':
        for b in o.data.bones:
            h=o.matrix_world@b.head_local
            print('   bone',b.name,'<-',b.parent.name if b.parent else '-',[round(x,3) for x in h])
print('IMAGES',[(i.name,tuple(i.size)) for i in bpy.data.images])
print('ACTIONS',len(bpy.data.actions))
