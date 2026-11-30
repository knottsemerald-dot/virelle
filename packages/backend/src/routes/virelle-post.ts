import { Router } from 'express';
import { currentVirellePost, getVirellePost, listVirellePost } from '../services/virelle-post.js';
const router=Router();
router.get('/virelle-post/current',(_req,res)=>{const edition=currentVirellePost();edition?res.json({edition}):res.status(404).json({error:'No edition yet'});});
router.get('/virelle-post/editions',(req,res)=>res.json({editions:listVirellePost(Number(req.query.limit)||40)}));
router.get('/virelle-post/editions/:id',(req,res)=>{const edition=getVirellePost(req.params.id);edition?res.json({edition}):res.status(404).json({error:'Edition not found'});});
export default router;
