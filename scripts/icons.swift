// Makes the iPhone icon, the launch image and the home screen icon of the web version from public/icon.svg. Run it after changing the icon: swift scripts/icons.swift
import AppKit

let svg = try String(contentsOfFile: "public/icon.svg", encoding: .utf8)
let assets = "ios/App/App/Assets.xcassets"

func render(_ svg: String, _ size: Int, _ path: String, opaque: Bool) throws {
    guard let image = NSImage(data: Data(svg.utf8)),
          let space = CGColorSpace(name: CGColorSpace.sRGB),
          let ctx = CGContext(data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: 0, space: space,
                              bitmapInfo: (opaque ? CGImageAlphaInfo.noneSkipLast : .premultipliedLast).rawValue)
    else { fatalError("cannot render \(path)") }
    NSGraphicsContext.current = NSGraphicsContext(cgContext: ctx, flipped: false)
    image.draw(in: NSRect(x: 0, y: 0, width: size, height: size))
    let png = NSBitmapImageRep(cgImage: ctx.makeImage()!).representation(using: .png, properties: [:])!
    try png.write(to: URL(fileURLWithPath: path))
}

// The system rounds the corners, so the icon has to fill the square without transparency
let square = svg.replacingOccurrences(of: "rx=\"28\"", with: "")
try render(square, 1024, "\(assets)/AppIcon.appiconset/AppIcon-512@2x.png", opaque: true)
try render(square, 180, "public/apple-touch-icon.png", opaque: true)
let hero = svg.replacingOccurrences(of: "<rect[^>]*/>", with: "", options: .regularExpression)
for scale in 1...3 { try render(hero, 200 * scale, "\(assets)/Splash.imageset/splash@\(scale)x.png", opaque: false) }
