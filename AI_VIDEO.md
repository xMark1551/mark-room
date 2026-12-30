# AI video with ComfyUI
1. Install ComfyUI and the models for a Wan 2.2 or LTX template. Run that template once in ComfyUI to confirm it works.
2. In the workflow, type {{prompt}} into the positive prompt and {{negative}} into the negative prompt.
3. Export it in API format (Workflow menu > Export (API)).
4. In the exported JSON, set these values as text where the nodes have them:
   "seed" (or "noise_seed"): "{{seed}}", "width": "{{width}}", "height": "{{height}}", "length": "{{frames}}"
   For image-to-video, set the LoadImage "image" value to "{{image}}".
5. In Mark Room open AI Video, test the connection, load the workflow and generate.
Start small (832x480, about 5 seconds). Low-VRAM options and quantized models are set in ComfyUI.
