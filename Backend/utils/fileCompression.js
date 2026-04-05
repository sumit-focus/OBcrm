const multer = require('multer');
const sharp = require('sharp');
const path = require('path');
const fs = require('fs').promises;

// Configure multer for file uploads
const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  const allowedTypes = /jpeg|jpg|png|gif|pdf|doc|docx|txt/;
  const extname = path.extname(file.originalname).toLowerCase();
  const mimetype = file.mimetype;

  const isImage = allowedTypes.test(extname) || mimetype.startsWith('image/');
  const isDocument = allowedTypes.test(extname) || mimetype.includes('document') || mimetype.includes('pdf');

  if (isImage || isDocument) {
    cb(null, true);
  } else {
    cb(new Error('Invalid file type. Only images and documents allowed.'), false);
  }
};

const upload = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  },
  fileFilter
});

/**
 * Compress and optimize uploaded images
 * @param {Buffer} buffer - Image buffer
 * @param {number} quality - Compression quality (1-100)
 * @returns {Promise<Buffer>} - Compressed image buffer
 */
const compressImage = async (buffer, quality = 80) => {
  try {
    return await sharp(buffer)
      .jpeg({ quality, progressive: true })
      .resize(1200, 1200, { 
        fit: sharp.fit.inside,
        withoutEnlargement: true
      })
      .toBuffer();
  } catch (error) {
    console.error('Image compression error:', error);
    throw error;
  }
};

/**
 * Process uploaded file (compress if image, validate if document)
 * @param {Object} file - Uploaded file object
 * @returns {Promise<Object>} - Processed file info
 */
const processUploadedFile = async (file) => {
  const isImage = file.mimetype.startsWith('image/');
  
  if (isImage) {
    // Compress image
    const compressedBuffer = await compressImage(file.buffer, 80);
    
    return {
      originalName: file.originalname,
      buffer: compressedBuffer,
      size: compressedBuffer.length,
      mimetype: 'image/jpeg',
      compressed: true,
      originalSize: file.size,
      compressionRatio: ((file.size - compressedBuffer.length) / file.size * 100).toFixed(2)
    };
  } else {
    // For documents, just return as-is (could add PDF compression here)
    return {
      originalName: file.originalname,
      buffer: file.buffer,
      size: file.size,
      mimetype: file.mimetype,
      compressed: false
    };
  }
};

/**
 * Middleware to handle file uploads with compression
 */
const handleFileUpload = async (req, res, next) => {
  try {
    upload.single('file')(req, res, async (err) => {
      if (err) {
        return res.status(400).json({
          success: false,
          message: 'File upload failed',
          error: err.message
        });
      }

      if (!req.file) {
        return res.status(400).json({
          success: false,
          message: 'No file uploaded'
        });
      }

      try {
        const processedFile = await processUploadedFile(req.file);
        
        // Generate unique filename
        const timestamp = Date.now();
        const ext = path.extname(processedFile.originalName);
        const baseName = path.basename(processedFile.originalName, ext);
        const filename = `${baseName}_${timestamp}${ext}`;
        
        // Save processed file
        const uploadPath = path.join(__dirname, '../uploads', filename);
        await fs.writeFile(uploadPath, processedFile.buffer);
        
        // Return file info
        res.status(200).json({
          success: true,
          message: 'File uploaded and processed successfully',
          data: {
            filename,
            originalName: processedFile.originalName,
            size: processedFile.size,
            mimetype: processedFile.mimetype,
            compressed: processedFile.compressed,
            compressionRatio: processedFile.compressionRatio,
            url: `/uploads/${filename}`
          }
        });
      } catch (processingError) {
        console.error('File processing error:', processingError);
        res.status(500).json({
          success: false,
          message: 'File processing failed',
          error: processingError.message
        });
      }
    });
  } catch (error) {
    console.error('Upload middleware error:', error);
    res.status(500).json({
      success: false,
      message: 'Server error during file upload',
      error: error.message
    });
  }
};

/**
 * Delete uploaded file
 * @param {string} filename - Filename to delete
 * @returns {Promise<boolean>} - Success status
 */
const deleteUploadedFile = async (filename) => {
  try {
    const filePath = path.join(__dirname, '../uploads', filename);
    await fs.unlink(filePath);
    return true;
  } catch (error) {
    console.error('File deletion error:', error);
    return false;
  }
};

/**
 * Get file statistics
 * @returns {Promise<Object>} - Upload statistics
 */
const getFileStats = async () => {
  try {
    const uploadsDir = path.join(__dirname, '../uploads');
    const files = await fs.readdir(uploadsDir);
    
    let totalSize = 0;
    let totalFiles = 0;
    let compressedFiles = 0;
    
    for (const file of files) {
      const filePath = path.join(uploadsDir, file);
      const stats = await fs.stat(filePath);
      totalSize += stats.size;
      totalFiles++;
      
      // Check if file is compressed (by naming convention)
      if (file.includes('_') && file.match(/\d+$/)) {
        compressedFiles++;
      }
    }
    
    return {
      totalFiles,
      totalSize,
      compressedFiles,
      compressionSavings: compressedFiles > 0 ? 'Estimated 30-50% size reduction' : 'N/A',
      averageFileSize: totalFiles > 0 ? Math.round(totalSize / totalFiles) : 0
    };
  } catch (error) {
    console.error('Error getting file stats:', error);
    return {
      totalFiles: 0,
      totalSize: 0,
      compressedFiles: 0,
      compressionSavings: 'Error retrieving stats',
      averageFileSize: 0
    };
  }
};

module.exports = {
  upload,
  handleFileUpload,
  deleteUploadedFile,
  getFileStats,
  compressImage,
  processUploadedFile
};
