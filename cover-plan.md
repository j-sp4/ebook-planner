# Cover & Image Generation Technical Plan

## Overview
A comprehensive image generation system for ebook covers and illustrations, starting with cover generation and designed to scale for full book illustration capabilities.

## Phase 1: Cover Generation

### Core Features
1. **AI Background Generation**
   - Text-to-image generation using AI (OpenAI DALL-E 3 or Replicate)
   - Style presets (fantasy, sci-fi, business, self-help, etc.)
   - Customizable prompts with book metadata integration

2. **Image Upload Support**
   - Accept user-uploaded images as backgrounds
   - Image validation (size, format, aspect ratio)
   - Basic image processing (resize, crop)

3. **Text Overlay System**
   - Dynamic text placement with customizable:
     - Title (with font selection, size, color)
     - Subtitle
     - Author name
     - Publisher/series info
   - Text effects (shadow, outline, gradient)
   - Automatic contrast adjustment for readability

4. **Cover Templates**
   - Pre-designed layouts for different genres
   - Customizable text zones
   - Safe areas for different publishing platforms

### Technical Architecture

#### Database Schema
```sql
-- Cover designs table
CREATE TABLE public.covers (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE,
  version INTEGER DEFAULT 1,
  background_type TEXT CHECK (background_type IN ('ai_generated', 'uploaded')),
  background_url TEXT,
  background_prompt TEXT,
  layout_config JSONB, -- Stores text positions, fonts, colors
  metadata JSONB, -- Additional design settings
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Image assets table (for future expansion)
CREATE TABLE public.image_assets (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE,
  asset_type TEXT CHECK (asset_type IN ('cover', 'illustration', 'background', 'element')),
  url TEXT NOT NULL,
  blob_url TEXT, -- Vercel Blob Store URL
  prompt TEXT,
  metadata JSONB, -- dimensions, format, etc.
  chapter_index INTEGER, -- for chapter-specific images
  page_number INTEGER, -- for page-specific images
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

#### Component Structure
```
/components/studio/
├── CoverDesigner.tsx          # Main cover design interface
├── ImageGenerator.tsx         # AI image generation component
├── ImageUploader.tsx          # Upload handling component
├── TextOverlayEditor.tsx      # Text positioning and styling
├── TemplateSelector.tsx       # Cover template selection
├── ImageCanvas.tsx           # Canvas for compositing
└── ExportControls.tsx        # Export options (size, format)

/lib/studio/
├── image-generation.ts       # AI image generation logic
├── image-processing.ts       # Image manipulation utilities
├── text-rendering.ts         # Text overlay calculations
├── export-utils.ts          # Export and download functions
└── blob-storage.ts          # Vercel Blob integration
```

#### API Routes
```
/api/studio/
├── generate-image/          # AI image generation endpoint
├── upload-image/           # Handle image uploads to Blob
├── process-cover/          # Composite cover generation
├── export-cover/           # Export final cover
└── templates/              # Get/save cover templates
```

### Image Generation Flow
1. User enters cover details (title, genre, style preferences)
2. System generates prompt based on book metadata + user input
3. AI generates background image
4. Image stored in Vercel Blob Store
5. User adjusts text overlay positioning
6. Final composite generated and saved

### Vercel Blob Store Integration
```typescript
// Example blob storage utilities
import { put, del, list } from '@vercel/blob';

export async function uploadImage(file: File, projectId: string) {
  const blob = await put(`covers/${projectId}/${file.name}`, file, {
    access: 'public',
  });
  return blob.url;
}

export async function deleteImage(url: string) {
  await del(url);
}
```

## Phase 2: Extended Image Generation (Future)

### Additional Features
1. **Chapter Illustrations**
   - Full-page illustrations
   - Inline images
   - Chapter header backgrounds

2. **Smart Image Placement**
   - AI-suggested placement based on text content
   - Automatic text flow around images
   - Responsive image sizing

3. **Image Styles**
   - Consistent style across book
   - Style transfer between images
   - Character consistency (for fiction)

4. **Advanced Editor**
   - Multi-layer editing
   - Image filters and effects
   - Masking and blending

### Component Reusability
The initial cover generator components will be designed with these future uses in mind:

- `ImageGenerator.tsx` → Reusable for any image generation
- `ImageCanvas.tsx` → Extensible for multi-layer editing
- `TextOverlayEditor.tsx` → Adaptable for page layouts
- Blob storage utilities → Universal image management

## Implementation Steps

### Phase 1.1: Basic Cover Generator
1. Set up database tables
2. Create Vercel Blob Store integration
3. Build ImageUploader component
4. Implement basic TextOverlayEditor
5. Create simple cover export

### Phase 1.2: AI Integration
1. Integrate AI image generation API
2. Build prompt engineering system
3. Add style presets
4. Implement ImageGenerator component

### Phase 1.3: Advanced Features
1. Add cover templates
2. Enhance text styling options
3. Build template management
4. Add export options (multiple sizes)

## Technical Considerations

### Performance
- Lazy load heavy image processing libraries
- Use Web Workers for canvas operations
- Implement image caching strategy
- Progressive image loading

### Image Quality
- Support high-res exports (300 DPI for print)
- Multiple export formats (PNG, JPG, WebP)
- Color profile management
- Compression optimization

### User Experience
- Real-time preview updates
- Undo/redo functionality
- Auto-save drafts
- Mobile-responsive design tools

### Cost Management
- Track AI generation usage per user
- Implement generation limits
- Cache generated images
- Optimize Blob storage usage

## API Design Example

```typescript
// Generate AI background
POST /api/studio/generate-image
{
  "prompt": "Epic fantasy landscape with dragons",
  "style": "fantasy",
  "bookMetadata": {
    "title": "The Dragon's Quest",
    "genre": "fantasy",
    "mood": "epic, adventurous"
  }
}

// Process and export cover
POST /api/studio/process-cover
{
  "backgroundUrl": "blob://...",
  "textOverlays": [
    {
      "text": "The Dragon's Quest",
      "type": "title",
      "position": { "x": 50, "y": 100 },
      "style": {
        "font": "Cinzel",
        "size": 72,
        "color": "#FFD700",
        "shadow": true
      }
    }
  ],
  "exportOptions": {
    "format": "png",
    "width": 1600,
    "height": 2560,
    "dpi": 300
  }
}
```

## Security & Validation
- Validate image uploads (type, size, dimensions)
- Sanitize AI prompts
- Rate limit generation endpoints
- Secure Blob URLs with expiration
- CORS configuration for Blob Store

## Dependencies
- `@vercel/blob` - Blob storage
- `openai` or `replicate` - AI image generation
- `canvas` or `konva` - Server-side image processing
- `fabric.js` or `konva` - Client-side canvas editing
- `sharp` - Image optimization
- Custom font loading for text overlays

This architecture provides a solid foundation for the initial cover generator while maintaining flexibility for future expansion into full book illustration capabilities.