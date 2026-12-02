// root.world and root.shop are not actual accesses.
export function example(root,key){
 const quoted='root.world';
 const first=root.world;
 const optional=root?.world;
 const computed=root['world'];
 root.world=first;
 root.world.furniture=first;
 root.world.items.push(first);
 const {world: local}=root;
 const alias=root;
 const aliased=alias.world;
 const dynamic=root[key];
 function shadow(root){return root.world;}
 return [quoted,first,optional,computed,local,aliased,dynamic,shadow];
}
