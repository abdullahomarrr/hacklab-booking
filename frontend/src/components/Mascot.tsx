import happy from '../assets/mascot-happy.png';
import sad from '../assets/mascot-sad.png';

interface MascotProps {
    mood?: 'happy' | 'sad';
    width: number;
}

const Mascot = ({ mood = 'happy', width }: MascotProps) => (
    <img src={mood === 'happy' ? happy : sad} alt="" width={width} style={{ height: 'auto', flex: 'none' }} />
);

export default Mascot;
