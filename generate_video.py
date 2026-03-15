import cv2
import numpy as np
import os

def create_sample_video(filename='sample_crowd.mp4', duration=10, fps=30):
    width, height = 1280, 720
    fourcc = cv2.VideoWriter_fourcc(*'mp4v')
    out = cv2.VideoWriter(filename, fourcc, fps, (width, height))

    # Create distinct "people" (circles) with different colors and trajectories
    people = [
        {'pos': [100, 300], 'vel': [5, 2], 'color': (0, 0, 255), 'size': 30},   # Red
        {'pos': [1200, 400], 'vel': [-4, -1], 'color': (0, 255, 0), 'size': 35}, # Green
        {'pos': [600, 100], 'vel': [2, 6], 'color': (255, 0, 0), 'size': 25},    # Blue
        {'pos': [300, 600], 'vel': [7, -3], 'color': (0, 255, 255), 'size': 40}, # Yellow
        {'pos': [900, 200], 'vel': [-3, 4], 'color': (255, 0, 255), 'size': 28}  # Magenta
    ]

    print(f"Generating {duration}s sample video: {filename}...")

    for frame_idx in range(duration * fps):
        # Create background (light gray)
        frame = np.full((height, width, 3), 240, dtype=np.uint8)
        
        # Draw "Billboard" area
        cv2.rectangle(frame, (400, 50), (880, 250), (50, 50, 50), -1)
        cv2.putText(frame, "ADVERTISEMENT", (480, 150), cv2.FONT_HERSHEY_SIMPLEX, 1.5, (255, 255, 255), 3)
        
        # Update and draw people
        for p in people:
            # Update position
            p['pos'][0] += p['vel'][0]
            p['pos'][1] += p['vel'][1]
            
            # Bounce off walls
            if p['pos'][0] < 0 or p['pos'][0] > width: p['vel'][0] *= -1
            if p['pos'][1] < 0 or p['pos'][1] > height: p['vel'][1] *= -1
            
            # Draw person
            center = (int(p['pos'][0]), int(p['pos'][1]))
            cv2.circle(frame, center, p['size'], p['color'], -1)
            # Add "head"
            cv2.circle(frame, (center[0], center[1] - p['size']), int(p['size']/1.5), (200, 200, 200), -1)

        # Add timestamp
        cv2.putText(frame, f"Frame: {frame_idx}", (50, 50), cv2.FONT_HERSHEY_SIMPLEX, 1, (0, 0, 0), 2)
        
        out.write(frame)

    out.release()
    print(f"[SUCCESS] Video generated successfully: {os.path.abspath(filename)}")

if __name__ == "__main__":
    create_sample_video(r'D:\core\sample_crowd.mp4')
