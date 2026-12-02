module.exports={
 forbidden:[
 {name:'no-fixture-core-to-ui',severity:'error',from:{path:'graph/(?:good|bad)/core\\.js$'},to:{path:'graph/(?:good|bad)/ui\\.js$'}},
 {name:'no-fixture-cycle',severity:'error',from:{path:'graph/(?:good|bad)/'},to:{circular:true}},
 {name:'existing-source-cycle-observation',severity:'warn',from:{path:'^src/'},to:{circular:true}}
 ],
 options:{doNotFollow:{path:'node_modules'},exclude:{path:'(^|/)node_modules/'},moduleSystems:['es6','cjs']}
};
